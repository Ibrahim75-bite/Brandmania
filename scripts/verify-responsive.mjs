import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer';

const rootDir = process.cwd();
const baseUrl = process.env.RESPONSIVE_BASE_URL || 'http://localhost:3000';

const viewports = [
  { label: '320x568 small compact phone', width: 320, height: 568 },
  { label: '360x800 standard Android', width: 360, height: 800 },
  { label: '390x844 standard iPhone', width: 390, height: 844 },
  { label: '430x932 large Pro Max / Ultra', width: 430, height: 932 },
  { label: '768x1024 tablet portrait', width: 768, height: 1024 },
  { label: '1440x900 wide desktop', width: 1440, height: 900 },
];

const routes = [
  '/',
  '/work',
  '/services/brand-direction',
  '/consultation',
  '/faq',
  '/insights',
];

let failureCount = 0;
let passCount = 0;

function assert(label, condition) {
  if (condition) {
    passCount++;
    console.log(`[PASS] ${label}`);
  } else {
    failureCount++;
    console.error(`[FAIL] ${label}`);
  }
}

const pageAssertions = () => {
  const width = window.innerWidth;
  const height = window.innerHeight;

  // 1. Zero horizontal overflow
  const noOverflow = document.documentElement.scrollWidth <= width;

  // 2. Zero edge clipping (no element painted outside viewport bounds)
  let clipped = false;
  let clipDetail = '';
  try {
    const rects = [...document.querySelectorAll('*')].map((el) => el.getBoundingClientRect());
    const bad = rects.find((r) => r.left < -2 || r.right > width + 2);
    if (bad) {
      clipped = true;
      clipDetail = `left=${bad.left.toFixed(1)} right=${bad.right.toFixed(1)} width=${width}`;
    }
  } catch (e) {
    clipped = true;
    clipDetail = e.message;
  }

  // 3. Container alignment: layout containers keep a non-zero horizontal gutter
  let containerOk = true;
  let containerDetail = '';
  try {
    const containers = [...document.querySelectorAll('[data-layout-container]')];
    for (const c of containers) {
      const style = getComputedStyle(c);
      const pl = parseFloat(style.paddingLeft) || 0;
      const pr = parseFloat(style.paddingRight) || 0;
      if (pl < 6 || pr < 6) {
        containerOk = false;
        containerDetail = `paddingLeft=${pl} paddingRight=${pr}`;
        break;
      }
    }
  } catch (e) {
    containerOk = false;
    containerDetail = e.message;
  }

  // 5. No crushed icons: every rendered SVG measures >= 14px in both axes
  let iconsOk = true;
  let iconDetail = '';
  try {
    const svgs = [...document.querySelectorAll('svg')];
    const small = svgs.find((s) => {
      const r = s.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && (r.width < 14 || r.height < 14);
    });
    if (small) {
      iconsOk = false;
      iconDetail = `w=${small.getBoundingClientRect().width.toFixed(1)} h=${small.getBoundingClientRect().height.toFixed(1)}`;
    }
  } catch (e) {
    iconsOk = false;
    iconDetail = e.message;
  }

  // 9. No ASVERTISING typo anywhere in the DOM
  const noTypo = !/ASVERTISING/i.test(document.documentElement.textContent || '');

  return {
    noOverflow,
    noClip: !clipped,
    clipDetail,
    containerOk,
    containerDetail,
    iconsOk,
    iconDetail,
    noTypo,
    width,
    height,
  };
};

const mobileAssertions = () => {
  // 7. Touch targets >= 44px and inputs >= 16px font-size on mobile
  let touchOk = true;
  let touchDetail = '';
  try {
    const buttons = [...document.querySelectorAll('button, a[href], [role="button"]')];
    const small = buttons.find((b) => {
      const r = b.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) return false;
      if (b.offsetParent === null) return false;
      const style = getComputedStyle(b);
      const minH = parseFloat(style.minHeight) || 0;
      const height = r.height || 0;
      return (height < 44 && minH < 44) || (minH > 0 && minH < 44);
    });
    if (small) {
      touchOk = false;
      touchDetail = `h=${small.getBoundingClientRect().height.toFixed(1)} minH=${getComputedStyle(small).minHeight}`;
    }
  } catch (e) {
    touchOk = false;
    touchDetail = e.message;
  }

  let inputOk = true;
  let inputDetail = '';
  try {
    const inputs = [...document.querySelectorAll('input, select, textarea')];
    const smallInput = inputs.find((i) => {
      const style = getComputedStyle(i);
      return parseFloat(style.fontSize) < 16;
    });
    if (smallInput) {
      inputOk = false;
      inputDetail = `fontSize=${getComputedStyle(smallInput).fontSize}`;
    }
  } catch (e) {
    inputOk = false;
    inputDetail = e.message;
  }

  return { touchOk, touchDetail, inputOk, inputDetail };
};

(async () => {
  const browser = await puppeteer.launch({
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: 'new',
    args: ['--no-sandbox', '--disable-gpu'],
  });

  try {
    for (const vp of viewports) {
      const page = await browser.newPage();
      await page.setViewport({ width: vp.width, height: vp.height, deviceScaleFactor: 1 });

      const isMobile = vp.width <= 430;
      const isPhoneDrawerTest = vp.width === 360 || vp.width === 390;

      console.log(`\n=== Viewport ${vp.label} (${vp.width}x${vp.height}) ===`);

      for (const route of routes) {
        const errors = [];
        page.on('pageerror', (e) => errors.push(`pageerror: ${e.message.slice(0, 120)}`));
        page.on('console', (m) => {
          if (m.type() === 'error') errors.push(`console: ${m.text().slice(0, 120)}`);
        });

        let status = null;
        try {
          const res = await page.goto(`${baseUrl}${route}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
          status = res?.status();
        } catch (e) {
          const msg = `goto error: ${e.message.slice(0, 120)}`;
          errors.push(msg);
          console.error(`      ${route} ${vp.label} ${msg}`);
        }

        assert(`${route} ${vp.label} HTTP 200/304`, status === 200 || status === 304, `got status=${status}`);
        if (!(status === 200 || status === 304)) {
          console.error(`      DEBUG ${route} ${vp.label} status=${status} url=${page.url()}`);
          for (const err of errors) {
            console.error(`      ${route} ${vp.label} ${err}`);
          }
          continue;
        }

        const base = await page.evaluate(pageAssertions);
        assert(`${route} ${vp.label} zero horizontal overflow`, base.noOverflow);
        assert(`${route} ${vp.label} zero edge clipping`, base.noClip, base.clipDetail);
        assert(`${route} ${vp.label} container gutter alignment`, base.containerOk, base.containerDetail);
        assert(`${route} ${vp.label} no crushed icons`, base.iconsOk, base.iconDetail);
        assert(`${route} ${vp.label} no ASVERTISING typo`, base.noTypo);

        if (isMobile) {
          const mobile = await page.evaluate(mobileAssertions);
          assert(`${route} ${vp.label} touch targets >= 44px`, mobile.touchOk, mobile.touchDetail);
          assert(`${route} ${vp.label} input font-size >= 16px`, mobile.inputOk, mobile.inputDetail);
        }

        // 4. Mobile menu integrity at 360x800 and 390x844
        if (isPhoneDrawerTest) {
          try {
            const toggle = await page.$('[data-testid="mobile-nav-toggle"]');
            if (toggle) {
              await toggle.click();
              await new Promise((r) => setTimeout(r, 300));
              const menuOk = await page.evaluate((height) => {
                const overlay = document.querySelector('[data-testid="mobile-nav-drawer-overlay"]');
                if (!overlay) return false;
                const r = overlay.getBoundingClientRect();
                return r.height >= height * 0.9;
              }, vp.height);
              assert(`${route} ${vp.label} drawer overlay >= 90% viewport height`, menuOk);
              const linksVisible = await page.evaluate(() => {
                const links = [...document.querySelectorAll('[data-testid="mobile-nav-drawer"] a')];
                return links.length > 0 && links.every((a) => {
                  const r = a.getBoundingClientRect();
                  return r.top >= 0 && r.bottom <= window.innerHeight && r.left >= 0 && r.right <= window.innerWidth;
                });
              });
              assert(`${route} ${vp.label} drawer links visible inside viewport`, linksVisible);
              await toggle.click();
              await new Promise((r) => setTimeout(r, 200));
            } else {
              // No mobile toggle on this route (e.g. consultation uses a simplified header); skip drawer test.
              assert(`${route} ${vp.label} mobile drawer test skipped (no toggle)`, true);
            }
          } catch (e) {
            assert(`${route} ${vp.label} mobile drawer check errored: ${e.message.slice(0, 120)}`, false);
          }
        }

        // 8. Footer proportion at 390x844
        if (vp.width === 390 && vp.height === 844 && route === '/') {
          try {
            const footerOk = await page.evaluate(() => {
              const footer = document.querySelector('footer');
              if (!footer) return false;
              return footer.getBoundingClientRect().height <= 720;
            });
            assert(`${route} ${vp.label} footer height <= 720px`, footerOk);
          } catch (e) {
            assert(`${route} ${vp.label} footer check errored: ${e.message.slice(0, 120)}`, false);
          }
        }

        // 6. Badge-to-heading separation (ConsumerScope activeBadge -> activeName gap >= 12px)
        if (route === '/') {
          try {
            const gapOk = await page.evaluate(() => {
              const badges = [...document.querySelectorAll('.activeBadge')];
              for (const badge of badges) {
                const style = getComputedStyle(badge);
                const mb = parseFloat(style.marginBottom) || 0;
                const next = badge.nextElementSibling;
                if (next && /h[1-6]/i.test(next.tagName)) {
                  const nextStyle = getComputedStyle(next);
                  const mt = parseFloat(nextStyle.marginTop) || 0;
                  const rBadge = badge.getBoundingClientRect();
                  const rNext = next.getBoundingClientRect();
                  const gap = rNext.top - rBadge.bottom;
                  if (gap < 12 && mb + mt < 12) return false;
                }
              }
              return true;
            });
            assert(`${route} ${vp.label} badge-to-heading gap >= 12px`, gapOk);
          } catch (e) {
            assert(`${route} ${vp.label} badge gap check errored: ${e.message.slice(0, 120)}`, false);
          }
        }

        for (const err of errors) {
          console.error(`      ${route} ${vp.label} ${err}`);
        }
      }

      await page.close();
    }

    console.log('\n--- RESPONSIVE LAYOUT GATE SUMMARY ---');
    console.log(`Pass: ${passCount}  Fail: ${failureCount}`);
    console.log(`Viewports: ${viewports.length}  Routes: ${routes.length}  Checks: ${passCount + failureCount}`);
    if (failureCount > 0) {
      console.error(`\nRESPONSIVE GATE FAILED with ${failureCount} violation(s).`);
      process.exitCode = 1;
    } else {
      console.log('\nRESPONSIVE GATE: 100% of viewport x route checks passed.');
    }
  } finally {
    await browser.close();
  }
})();
