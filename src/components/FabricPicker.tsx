import { FABRICS, FABRIC_INFO, type Fabric } from '../data';

interface FabricPickerProps {
  value: Fabric;
  onChange: (f: Fabric) => void;
  /** light: sobre fondo claro · dark: sobre fondo oscuro (portada, mayorista) */
  tone?: 'light' | 'dark';
  /** Muestra la descripción de la tela elegida debajo de los botones. */
  showInfo?: boolean;
  size?: 'sm' | 'md';
}

/** Selector de tela: Algodón pesado / Polialgodón. */
export default function FabricPicker({ value, onChange, tone = 'light', showInfo = false, size = 'md' }: FabricPickerProps) {
  const pad = size === 'sm' ? 'px-2 py-1 text-[11px]' : 'px-3 py-1.5 text-xs';
  return (
    <div>
      <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Tipo de tela">
        {FABRICS.map(f => {
          const on = value === f;
          const cls =
            tone === 'dark'
              ? on ? 'bg-bone text-espresso border-bone' : 'text-bone border-bone/40 hover:border-bone'
              : on ? 'bg-espresso text-bone border-espresso' : 'bg-white text-espresso border-border hover:border-espresso';
          return (
            <button
              key={f}
              type="button"
              role="radio"
              aria-checked={on}
              title={FABRIC_INFO[f]}
              onClick={() => onChange(f)}
              className={`${pad} rounded-lg font-semibold border transition-colors whitespace-nowrap ${cls}`}
            >
              {f}
            </button>
          );
        })}
      </div>
      {showInfo && (
        <p className={`mt-1.5 text-xs leading-snug ${tone === 'dark' ? 'text-bone/70' : 'text-mocha'}`}>{FABRIC_INFO[value]}</p>
      )}
    </div>
  );
}
