import type { ComponentPropsWithRef } from 'react';
import styles from './SectionTitle.module.css';

/**
 * The title of a section on a page or of a card: one size everywhere (`--text-md`), whatever the module. `as="h3"` for a
 * section inside a section. `className` is for the space around it, never for its size, weight or colour.
 */
export function SectionTitle({
  as: Tag = 'h2',
  className,
  ...rest
}: ComponentPropsWithRef<'h2'> & { as?: 'h2' | 'h3' }) {
  return <Tag className={className ? `${styles.title} ${className}` : styles.title} {...rest} />;
}
