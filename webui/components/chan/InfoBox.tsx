import type { ReactNode } from 'react';
import home from '@/styles/5chan/home.module.css';

/** One section of a text page (Legal, FAQ), boxed like 5chan's home and rules boxes. */
export function InfoBox({ id, title, children }: { id?: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className={home.box}>
      <div className={home.boxBar}>
        <h2>{title}</h2>
      </div>
      <div className={home.boxContent}>{children}</div>
    </section>
  );
}
