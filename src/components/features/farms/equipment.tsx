/** Dessins simples du matériel, inventés pour l'application. */
const shapes: Record<string, React.ReactNode> = {
  feeder: <><path d="M14 40h36l-5 10H19z" /><path d="M24 16h16v18H24z" /><path d="M20 34h24" /></>,
  drinker: <><path d="M20 46h24" /><path d="M24 20h16v20H24z" /><path d="M32 8c4 5 6 8 6 10a6 6 0 0 1-12 0c0-2 2-5 6-10z" /></>,
  heater: <><path d="M12 30 32 14l20 16z" /><path d="M24 38v8M32 40v10M40 38v8" /></>,
  thermo: <><path d="M28 12a4 4 0 0 1 8 0v26a9 9 0 1 1-8 0z" /><path d="M32 24v20" /></>,
  scale: <><rect x="12" y="34" width="40" height="16" rx="4" /><path d="M20 34c0-8 5-14 12-14s12 6 12 14M32 34l6-8" /></>,
  spray: <><rect x="18" y="24" width="20" height="28" rx="4" /><path d="M22 24v-8h12v8M38 30c10 0 10-12 14-12" /></>,
  pond: <><path d="M8 24h48l-8 26H16z" /><path d="M14 32c6-4 10 4 18 0s12 4 18 0" /></>,
  net: <><circle cx="26" cy="24" r="14" /><path d="M36 34 54 52M16 18l20 12M16 30l18-18" /></>,
  kit: <><rect x="10" y="22" width="44" height="28" rx="5" /><path d="M24 22v-6h16v6M32 28v16M24 36h16" /></>,
  aerator: <><circle cx="32" cy="34" r="6" /><path d="M32 28V14M32 40v14M26 34H12M38 34h14M22 24l-6-6M42 44l6 6" /></>,
};
export const EquipmentIcon = ({ name, className = 'size-14' }: { name: string; className?: string }) => (
  <svg viewBox="0 0 64 64" className={className} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{shapes[name] ?? shapes.kit}</svg>
);
