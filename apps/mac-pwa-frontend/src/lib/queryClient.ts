import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000, // 5 min
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

// Consultas que dependen de los usuarios: el listado de usuarios, el contador de
// usuarios de cada categoría, los pagos y los rankings. Al crear o borrar un
// usuario hay que invalidarlas todas; si no, la caché sigue enseñando los datos
// anteriores (por ejemplo, los pagos de un usuario que ya no existe).
// Se invalidan por prefijo (así se refrescan también todas las combinaciones de
// filtros de cada lista) y con refetchType: 'all' porque algunas de estas listas
// tienen refetchOnMount: false y, sin esta opción, quedarían obsoletas al
// volver a abrirlas.
export async function invalidateUsuarisDependents(): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: ['usuaris'], refetchType: 'all' }),
    queryClient.invalidateQueries({ queryKey: ['categories'], refetchType: 'all' }),
    queryClient.invalidateQueries({ queryKey: ['pagaments'], refetchType: 'all' }),
    queryClient.invalidateQueries({ queryKey: ['rankings'], refetchType: 'all' }),
    queryClient.invalidateQueries({ queryKey: ['atletaRankings'], refetchType: 'all' }),
  ]);
}

// Consultas que dependen de los rankings: la lista de rankings, la de sus
// atletas y la de las pruebas. Cuando cambia un ranking (se crea, se renombra o
// se borra) hay que refrescarlas todas: el número de atletas y el de rankings de
// cada prueba se muestran en las listas.
export async function invalidateRankingsDependents(): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: ['rankings'], refetchType: 'all' }),
    queryClient.invalidateQueries({ queryKey: ['atletaRankings'], refetchType: 'all' }),
    queryClient.invalidateQueries({ queryKey: ['provas'], refetchType: 'all' }),
  ]);
}

// Consultas que dependen de las noticias: la lista de noticias y el detalle de
// cada una. Cuando se crea, edita o borra una noticia hay que refrescarlas
// todas: la lista muestra la portada y el número de imágenes, y el detalle
// muestra el texto y las imágenes. El prefijo ['noticies'] cubre el detalle de
// cualquier noticia, aunque su consulta no esté montada en ese momento.
export async function invalidateNoticiesDependents(): Promise<void> {
  await queryClient.invalidateQueries({ queryKey: ['noticies'], refetchType: 'all' });
}

// Consultas que dependen de las remesas: la lista de remesas, el detalle (y la
// conciliación) de una remesa, la vista previa de la creación y los pagos.
// Cuando una remesa cambia de estado sus recibos también cambian (de PENDENT a
// EN_REMESA al enviarla, a PAGAT o RETORNAT al conciliarla, y de vuelta a
// PENDENT al anularla), así que hay que invalidar las dos listas.
// El prefijo ['remesas'] cubre el detalle de cualquier remesa, aunque su
// consulta no esté montada en ese momento: al invalidarla queda marcada como
// obsoleta y se refresca en cuanto se vuelve a abrir el diálogo.
export async function invalidateRemesesDependents(): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: ['remeses'], refetchType: 'all' }),
    queryClient.invalidateQueries({ queryKey: ['pagaments'], refetchType: 'all' }),
  ]);
}
