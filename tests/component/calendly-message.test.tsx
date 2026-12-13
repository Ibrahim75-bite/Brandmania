import React from 'react';
import { it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { ConsultationClient } from '@/app/consultation/ConsultationClient';

const push = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); push.mockClear(); });
it('requires both Calendly origin and the current iframe source before routing', () => {
  vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} });
  const setAttribute = Element.prototype.setAttribute;
  vi.spyOn(Element.prototype, 'setAttribute').mockImplementation(function (this: Element, name: string, value: string) {
    if (this.tagName === 'IFRAME' && name === 'src') setAttribute.call(this, 'srcdoc', '<html><body>Offline calendar fixture</body></html>');
    return setAttribute.call(this, name, value);
  });
  render(<ConsultationClient />);
  fireEvent.click(screen.getByRole('button', { name: /Initialize live calendar/i }));
  const iframe = screen.getByTitle('Schedule a 30-minute strategy call') as HTMLIFrameElement;
  const data = { event: 'calendly.event_scheduled' };
  window.dispatchEvent(new MessageEvent('message', { origin: 'https://evil.example', data, source: iframe.contentWindow }));
  window.dispatchEvent(new MessageEvent('message', { origin: 'https://calendly.com', data, source: window }));
  window.dispatchEvent(new MessageEvent('message', { origin: 'https://calendly.com', data, source: null }));
  expect(push).not.toHaveBeenCalled();
  window.dispatchEvent(new MessageEvent('message', { origin: 'https://calendly.com', data, source: iframe.contentWindow }));
  expect(push).toHaveBeenCalledWith('/consultation/thank-you?type=booked');
});
