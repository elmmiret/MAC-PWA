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
  ]);
}
