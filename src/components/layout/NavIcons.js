// Line icons for the tab bar (24px, 1.8 stroke). Emoji looked different on
// every device, and iOS draws the calendar emoji as "July 17".

const Svg = ({ children, filled }) => (
  <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor"
    strokeWidth={filled ? 2.2 : 1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
);

export const HomeIcon = (p) => (
  <Svg {...p}><path d="M3.5 10.5L12 3.5l8.5 7" /><path d="M5.5 9v10.5h13V9" /><path d="M10 19.5v-5h4v5" /></Svg>
);

export const CalendarIcon = (p) => (
  <Svg {...p}><rect x="3.5" y="5" width="17" height="15.5" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4" /><path d="M8 14h2M14 14h2M8 17h2" /></Svg>
);

export const TodoIcon = (p) => (
  <Svg {...p}><rect x="3.5" y="3.5" width="17" height="17" rx="4" /><path d="M8 12.5l2.8 2.8L16.5 9.5" /></Svg>
);

export const CartIcon = (p) => (
  <Svg {...p}><path d="M3 4h2.2l2.3 11h10.8l2-8H6.4" /><circle cx="9.5" cy="19" r="1.4" /><circle cx="17" cy="19" r="1.4" /></Svg>
);

export const DigestIcon = (p) => (
  <Svg {...p}><path d="M4.5 5.5h12v13a1.5 1.5 0 0 0 1.5 1.5H6a1.5 1.5 0 0 1-1.5-1.5z" /><path d="M16.5 9h3v9.5a1.5 1.5 0 0 1-3 0" /><path d="M7.5 9h6M7.5 12.5h6M7.5 16h4" /></Svg>
);
