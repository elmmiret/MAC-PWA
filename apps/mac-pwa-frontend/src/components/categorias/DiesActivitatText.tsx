import { DIES_SETMANA } from '../../lib/categorias';

interface DiesActivitatTextProps {
  // Dies de la categoria (valors de l'enum DiesSetmana).
  value: string[];
}

// Els dies d'activitat en text: les abreviatures dels dies de la categoria,
// separades per comes (p. ex. «Dl, Dm»).
//
// És la versió de només lectura per a les files de la taula: no hi ha boles, només
// el text. El text visible és decoratiu (`aria-hidden`), perquè el que llegeix un
// lector de pantalla és el text alternatiu amb els noms complets dels dies.
export function DiesActivitatText({ value }: DiesActivitatTextProps) {
  const selected = DIES_SETMANA.filter((dia) => value.includes(dia.value));

  if (selected.length === 0) {
    return <span className="text-text-secondary">Sense dies definits</span>;
  }

  return (
    <span className="flex flex-wrap items-center gap-x-2">
      <span aria-hidden="true" className="tabular-nums">{selected.map((dia) => dia.short).join(', ')}</span>
      <span className="sr-only">{selected.map((dia) => dia.label).join(', ')}</span>
    </span>
  );
}
