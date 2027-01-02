export interface NavLink {
  label: string;
  href: string;
  badge?: string;
}

export const MAIN_NAV_LINKS: NavLink[] = [
  { label: 'Manifesto', href: '/#manifesto' },
  { label: 'System', href: '/#system' },
  { label: 'Disciplines', href: '/#disciplines' },
  { label: 'Work', href: '/#work' },
  { label: 'Insights', href: '/insights' },
  { label: 'FAQ', href: '/faq' },
];

export const FOOTER_SECTIONS = [
  {
    title: 'Practice',
    links: [
      { label: 'Selected Work', href: '/work' },
      { label: 'Disciplines', href: '/services' },
      { label: 'Insights', href: '/insights' },
      { label: 'FAQ', href: '/faq' },
    ],
  },
  {
    title: 'Interactive',
    links: [
      { label: 'Consultation', href: '/consultation' },
      { label: 'Qualification', href: '/#qualification' },
    ],
  },
  {
    title: 'Legal',
    links: [
      { label: 'Privacy Policy', href: '/privacy' },
      { label: 'Terms of Use', href: '/terms' },
      { label: 'Cookie Policy', href: '/cookies' },
      { label: 'Data Deletion', href: '/privacy#data-deletion' },
    ],
  },
];
