/** Custom icons: 24 px grid, one 1.5 px stroke, round ends. Only where they carry meaning. */
import type { ReactElement, ReactNode, SVGProps } from 'react';

type P = SVGProps<SVGSVGElement> & { size?: number };

function Svg({ size = 18, children, ...rest }: P & { children: ReactNode }): ReactElement {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden {...rest}>
      {children}
    </svg>
  );
}

/** Submit: a short shaft into a tall, narrow head, like a pen stroke. */
export const Arrow = (p: P): ReactElement => (
  <Svg {...p}>
    <path d="M4.5 12h14" />
    <path d="M13.5 6.5 19 12l-5.5 5.5" />
  </Svg>
);

/** Copy: a swatch card over a second one, offset down-right. */
export const Copy = (p: P): ReactElement => (
  <Svg {...p}>
    <path d="M9 9h10v10.5H9z" />
    <path d="M5 15V5h10" />
  </Svg>
);

export const Check = (p: P): ReactElement => (
  <Svg {...p}>
    <path d="m5 12.5 4.5 4.5L19 7" />
  </Svg>
);

/** Light: a disc with four long and four short rays. */
export const Sun = (p: P): ReactElement => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="3.75" />
    <path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.6 5.6l1.2 1.2M17.2 17.2l1.2 1.2M5.6 18.4l1.2-1.2M17.2 6.8l1.2-1.2" />
  </Svg>
);

/** Dark: a crescent cut by a second circle. */
export const Moon = (p: P): ReactElement => (
  <Svg {...p}>
    <path d="M19.5 14.2A7.8 7.8 0 0 1 9.8 4.5a7.8 7.8 0 1 0 9.7 9.7Z" />
  </Svg>
);

/** Agent: the arrow leaving a bracket, "hand it off". */
export const Send = (p: P): ReactElement => (
  <Svg {...p}>
    <path d="M8 5H5v14h3" />
    <path d="M11 12h9" />
    <path d="m16.5 8.5 3.5 3.5-3.5 3.5" />
  </Svg>
);
