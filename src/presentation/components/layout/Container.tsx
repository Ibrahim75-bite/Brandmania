import React, { HTMLAttributes } from 'react';

export interface ContainerProps extends HTMLAttributes<HTMLDivElement> {
  size?: 'sm' | 'md' | 'lg' | 'full';
}

const sizeMap: Record<'sm' | 'md' | 'lg' | 'full', string> = {
  sm: '760px',
  md: '1080px',
  lg: '1360px',
  full: '1480px',
};

export function Container({
  children,
  size = 'full',
  style,
  ...props
}: ContainerProps) {
  return (
    <div
      data-layout-container={size}
      style={{
        width: '100%',
        maxWidth: sizeMap[size],
        paddingInline: 'var(--gutter-x)',
        paddingBlock: 0,
        margin: '0 auto',
        minWidth: 0,
        ...style,
      }}
      {...props}
    >
      {children}
    </div>
  );
}
