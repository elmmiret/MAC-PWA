import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { InfiniteData } from '@tanstack/react-query';
import type { CategoriaResponseDTO, PaginatedUsuarisResponseDTO, UsuariResponseDTO } from 'shared';
import { ApiError, apiDelete, apiGet, apiPatch, apiPost } from '../lib/api';
import { useAuth } from '../hooks/useAuth';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { getUsuariDisplayName } from '../lib/usuari';
import { invalidateUsuarisDependents } from '../lib/queryClient';
import {
  EMPTY_USUARIS_FILTERS,
  buildUsuarisApiQuery,
  countActiveUsuarisFilters,
  hasActiveUsuarisFilters,
  mergeUsuarisFilters,
  parseUsuarisFilters,
  todayInAppTimeZone,
  type UsuarisFiltersState,
} from '../lib/usuaris-filters';
import { EmptyState, LoadingSkeleton, QueryError } from '../components/ui/QueryFeedback';
import { EditIconButton } from '../components/ui/EditIconButton';
import { PaymentsIconButton } from '../components/ui/PaymentsIconButton';
import { PaymentsPageIconButton } from '../components/ui/PaymentsPageIconButton';
import { UsuariAvatar } from '../components/usuaris/UsuariAvatar';
import { PromoteAdminButton } from '../components/usuaris/PromoteAdminButton';
import { DemoteAdminButton } from '../components/usuaris/DemoteAdminButton';
import { UsuarisAdminSelector } from '../components/usuaris/UsuarisAdminSelector';
import { UsuariDialog } from '../components/usuaris/UsuariDialog';
import { UsuariPagamentsDialog } from '../components/usuaris/UsuariPagamentsDialog';
import { UsuariRegisterDialog } from '../components/usuaris/UsuariRegisterDialog';
import { UsuariFamiliarDialog } from '../components/usuaris/UsuariFamiliarDialog';
import {
  UsuariCategoriaDialog,
  type UsuariCategoriaDialogMode,
} from '../components/usuaris/UsuariCategoriaDialog';
import { UsuarisFilters } from '../components/usuaris/UsuarisFilters';
import { TableHeader } from '../components/ui/TableHeader';
import { DeleteIconButton } from '../components/ui/DeleteIconButton';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';

// Nombre d'usuaris que es demanen per pàgina.
const USUARIS_PAGE_SIZE = 10;

// Les pàgines carregades es conserven en memòria per no tornar-les a demanar
// quan l'usuari torna a fer scroll cap amunt.
const USUARIS_STALE_TIME_MS = 5 * 60 * 1000;
const USUARIS_GC_TIME_MS = 30 * 60 * 1000;

interface SelectedUsuari {
  usuari: UsuariResponseDTO;
  mode: 'view' | 'edit';
}

export function UsuarisPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [selected, setSelected] = useState<SelectedUsuari | null>(null);
  const [pagamentsUsuari, setPagamentsUsuari] = useState<UsuariResponseDTO | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  // Ids marcats explícitament i flag de «tota la llista filtrada» (per quan hi ha
  // usuaris que encara no estan carregats).
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectAllMatching, setSelectAllMatching] = useState(false);
  const [isRegisterOpen, setIsRegisterOpen] = useState(false);
  // L'usuari acabat de registrar: s'obre el seu diàleg d'edició per completar
  // les dades que falten i s'avisa si no acaba visible a la llista.
  const [registeredUsuari, setRegisteredUsuari] = useState<UsuariResponseDTO | null>(null);
  // L'id de l'usuari l'avís del diàleg («usuari registrat»): només hi és fins
  // que el diàleg es tanca o les dades es desen.
  const [noticeUsuariId, setNoticeUsuariId] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [isFamiliarOpen, setIsFamiliarOpen] = useState(false);
  const [categoriaDialogMode, setCategoriaDialogMode] = useState<UsuariCategoriaDialogMode | null>(null);
  const [isUpdatingCategoria, setIsUpdatingCategoria] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<UsuariResponseDTO | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [pendingPromote, setPendingPromote] = useState<UsuariResponseDTO | null>(null);
  const [promoteError, setPromoteError] = useState<string | null>(null);
  const [pendingDemote, setPendingDemote] = useState<UsuariResponseDTO | null>(null);
  const [demoteError, setDemoteError] = useState<string | null>(null);

  // Els filtres viuen a la URL: es poden compartir, recarregar i usar el botó "enrere".
  const filters = useMemo(() => parseUsuarisFilters(searchParams), [searchParams]);
  const activeFilterCount = countActiveUsuarisFilters(filters);
  const hasFilters = hasActiveUsuarisFilters(filters);

  // La cerca s'envia al backend amb retard per no fer una petició per cada tecla.
  // Els dos camps de text (nom i número de soci) tenen el seu prop retard.
  const cercaDebounced = useDebouncedValue(filters.cerca, 300);
  const numeroSociDebounced = useDebouncedValue(filters.numeroSoci, 300);
  const emailDebounced = useDebouncedValue(filters.email, 300);
  const queryFilters = useMemo(
    () => ({
      ...filters,
      cerca: cercaDebounced,
      numeroSoci: numeroSociDebounced,
      email: emailDebounced,
    }),
    [filters, cercaDebounced, numeroSociDebounced, emailDebounced],
  );

  const usuarisQueryKey = ['usuaris', 'infinite', user?.id, queryFilters] as const;

  const usuarisQuery = useInfiniteQuery({
    queryKey: usuarisQueryKey,
    queryFn: ({ pageParam }) =>
      apiGet<PaginatedUsuarisResponseDTO>(
        `/usuaris/allUsuaris/paginated${buildUsuarisApiQuery(queryFilters, USUARIS_PAGE_SIZE)}` +
          (pageParam ? `&cursor=${encodeURIComponent(pageParam)}` : ''),
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: user?.admin === true,
    staleTime: USUARIS_STALE_TIME_MS,
    gcTime: USUARIS_GC_TIME_MS,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
  });

  const categoriesQuery = useQuery({
    queryKey: ['categories', user?.id],
    queryFn: () => apiGet<CategoriaResponseDTO[]>('/categories'),
    enabled: user?.admin === true,
  });

  const usuaris = useMemo(
    () => usuarisQuery.data?.pages.flatMap((page) => page.data) ?? [],
    [usuarisQuery.data],
  );
  const total = usuarisQuery.data?.pages[0]?.total ?? 0;

  // L'usuari acabat de registrar pot no ser a les pàgines carregades: la llista
  // es pagina pel número de soci (ordre ascendent) i els filtres poden
  // excloure'l.
  const registeredVisible = registeredUsuari
    ? usuaris.some((usuari) => usuari.id === registeredUsuari.id)
    : true;

  // Estat de la selecció: quants usuaris hi ha seleccionats i si la casella
  // de la capçalera s'ha de mostrar a mitges.
  const allLoadedSelected = usuaris.length > 0 && usuaris.every((usuari) => selectedIds.includes(usuari.id));
  const someLoadedSelected = selectedIds.length > 0 && !allLoadedSelected;
  const selectedCount = selectAllMatching ? total : selectedIds.length;
  const hasSelection = selectedCount > 0;

  const categoriesById = useMemo(
    () => new Map((categoriesQuery.data ?? []).map((categoria) => [categoria.id, categoria.tipus])),
    [categoriesQuery.data],
  );

  // Usuarios seleccionados (los marcados explícitamente, que siempre están cargados).
  const selectedUsuaris = useMemo(
    () => usuaris.filter((usuari) => selectedIds.includes(usuari.id)),
    [usuaris, selectedIds],
  );

  // Categorías distintas de los usuarios seleccionados.
  const selectedCategoryIds = useMemo(
    () => [...new Set(selectedUsuaris.map((usuari) => usuari.categoriaId).filter((id): id is string => Boolean(id)))],
    [selectedUsuaris],
  );

  function getCategoryName(usuari: UsuariResponseDTO): string {
    // El tipus de la categoria ve al propi DTO (categoriaTipus); el mapa de
    // categories és el respaldo (per exemple, si la categoria no s'ha carregat).
    if (usuari.categoriaTipus) return usuari.categoriaTipus;
    if (!usuari.categoriaId) return 'Sense categoria';
    return categoriesById.get(usuari.categoriaId) ?? 'Categoria no disponible';
  }

  // Línia secundària de la fila: número de soci i categoria de l'usuari.
  function getSecondaryLine(usuari: UsuariResponseDTO): string {
    const numeroSoci = usuari.numeroSoci ? `${usuari.numeroSoci} · ` : '';
    return `${numeroSoci}${getCategoryName(usuari)}`;
  }

  // Va a la pàgina de pagaments amb el filtre de l'usuari aplicat (el número
  // de soci es mostra al camp de número de soci de la pàgina).
  function goToPagamentsPage(usuari: UsuariResponseDTO) {
    const numeroSoci = usuari.numeroSoci ? `?numeroSoci=${encodeURIComponent(usuari.numeroSoci)}` : '';
    navigate(`/pagaments${numeroSoci}`);
  }

  function handleFiltersChange(next: UsuarisFiltersState) {
    // La selecció es refereix al filtre anterior: en canviar-lo, es deselecciona tot.
    clearSelection();
    setSearchParams(mergeUsuarisFilters(searchParams, next), { preventScrollReset: true });
  }

  // La cerca s'escriu a la URL amb "replace" per no omplir l'historial amb cada tecla.
  function handleCercaChange(cerca: string) {
    clearSelection();
    setSearchParams(mergeUsuarisFilters(searchParams, { ...filters, cerca }), {
      replace: true,
      preventScrollReset: true,
    });
  }

  // El número de soci es fa igual que la cerca: és un camp de text i no ha de
  // generar una entrada d'historial per cada tecla.
  // El correu també és un camp de text: es fa igual que la cerca.
  function handleEmailChange(email: string) {
    clearSelection();
    setSearchParams(mergeUsuarisFilters(searchParams, { ...filters, email }), {
      replace: true,
      preventScrollReset: true,
    });
  }

  function handleNumeroSociChange(numeroSoci: string) {
    clearSelection();
    setSearchParams(mergeUsuarisFilters(searchParams, { ...filters, numeroSoci }), {
      replace: true,
      preventScrollReset: true,
    });
  }

  function handleClearFilters() {
    setSearchParams(mergeUsuarisFilters(searchParams, EMPTY_USUARIS_FILTERS), {
      replace: true,
      preventScrollReset: true,
    });
  }

  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = usuarisQuery;

  // Carrega la pàgina següent quan el sentinel entra a la zona visible.
  useEffect(() => {
    const node = sentinelRef.current;
    if (!node) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry?.isIntersecting && hasNextPage && !isFetchingNextPage) {
          void fetchNextPage();
        }
      },
      { rootMargin: '300px 0px' },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  // Elimina un usuari. La fila desaparece de la lista al instante (actualización
  // optimista) y después se vuelve a pedir al servidor para confirmar el cambio.
  async function confirmDelete() {
    if (!pendingDelete) return;

    const usuari = pendingDelete;
    setIsDeleting(true);
    setActionError(null);

    try {
      await apiDelete<void>(`/usuaris/${usuari.id}`);

      // La clave es la de las listas paginadas: bajo el prefijo ['usuaris'] también
      // viven las consultas auxiliares (búsqueda del familiar, comprobación del
      // número de soci), que no tienen 'pages' y harían fallar el actualizador.
      queryClient.setQueriesData<InfiniteData<PaginatedUsuarisResponseDTO>>(
        { queryKey: ['usuaris', 'infinite'] },
        (current) =>
          current
            ? {
                ...current,
                pages: current.pages.map((page) => ({
                  ...page,
                  total: page.total > 0 ? page.total - 1 : page.total,
                  data: page.data.filter((row) => row.id !== usuari.id),
                })),
              }
            : current,
      );

      setPendingDelete(null);
      setActionMessage(
        `S’ha eliminat l’usuari ${usuari.numeroSoci ?? usuari.emailPrincipal}.`,
      );

      // El usuario borrado también desaparece de las categorías (contador de
      // usuarios), de los pagos y de los rankings.
      await invalidateUsuarisDependents();
    } catch (error) {
      setPendingDelete(null);
      setActionError(
        error instanceof ApiError ? error.message : 'No s’ha pogut eliminar l’usuari.',
      );

      // Si el borrado no se ha hecho, la lista se vuelve a pedir para que el
      // usuario siga visible (el borrado optimista solo se aplica si la petición va bien).
      await invalidateUsuarisDependents();
    } finally {
      setIsDeleting(false);
    }
  }

  // Asigna una categoría a los usuarios seleccionados. El diálogo pide cuál es.
  function handleAssignCategoria() {
    setCategoriaDialogMode('assign');
  }

  // Quita la categoría de los usuarios seleccionados. Si todos compartían la
  // misma categoría se quita directamente; si hay más de una, el diálogo pide
  // cuál se debe quitar.
  async function handleRemoveCategoria() {
    if (selectedCategoryIds.length === 0) {
      setActionMessage('Els usuaris seleccionats ja estan sense categoria.');
      return;
    }

    if (selectedCategoryIds.length > 1) {
      setCategoriaDialogMode('unset');
      return;
    }

    setIsUpdatingCategoria(true);
    setActionError(null);

    try {
      await apiPatch(`/categories/unset/${selectedCategoryIds[0]}`, {
        usuariIds: selectedIds,
      });
      // Solo se ven afectados los usuarios que tenían esa categoría.
      const affected = selectedUsuaris.filter((usuari) => usuari.categoriaId === selectedCategoryIds[0]).length;
      setActionMessage(
        `${affected} ${affected === 1 ? 'usuari s’ha quedat' : 'usuaris s’han quedat'} sense categoria.`,
      );
      clearSelection();
      await invalidateUsuarisDependents();
    } catch (error) {
      setActionError(
        error instanceof ApiError ? error.message : 'No s’han pogut treure la categoria dels usuaris.',
      );
    } finally {
      setIsUpdatingCategoria(false);
    }
  }

  function clearSelection() {
    setSelectedIds([]);
    setSelectAllMatching(false);
  }

  // Marca o desmarca un usuari. Si estava seleccionat «tot el filtre», en
  // desmarcar una fila es passa a una selecció explícita de les files carregades.
  function toggleRow(id: string) {
    if (selectAllMatching) {
      setSelectAllMatching(false);
      setSelectedIds(usuaris.filter((usuari) => usuari.id !== id).map((usuari) => usuari.id));
      return;
    }

    setSelectedIds((current) =>
      current.includes(id) ? current.filter((selectedId) => selectedId !== id) : [...current, id],
    );
  }

  // La casella de la capçalera selecciona tots els usuaris que compleixen el
  // filtre actual, encara que no estiguin carregats.
  function toggleAll() {
    if (selectAllMatching || allLoadedSelected) {
      clearSelection();
      return;
    }

    setSelectAllMatching(true);
    setSelectedIds(usuaris.map((usuari) => usuari.id));
  }

  function handleUpdated(updatedUsuari: UsuariResponseDTO) {
    // L'avís «usuari registrat» ja no cal: les dades s'han desat.
    if (noticeUsuariId === updatedUsuari.id) setNoticeUsuariId(null);
    // Actualitza l'usuari dins de la pàgina on es troba, sense invalidar la consulta
    // (invalidar tornaria a demanar totes les pàgines ja carregades).
    // La clave es la de las listas paginadas (ver la nota del borrado).
    queryClient.setQueriesData<InfiniteData<PaginatedUsuarisResponseDTO>>(
      { queryKey: ['usuaris', 'infinite'] },
      (current) =>
        current
          ? {
              ...current,
              pages: current.pages.map((page) => ({
                ...page,
                data: page.data.map((usuari) =>
                  usuari.id === updatedUsuari.id ? updatedUsuari : usuari,
                ),
              })),
            }
          : current,
    );
    setSelected((current) => current?.usuari.id === updatedUsuari.id
      ? { ...current, usuari: updatedUsuari }
      : current,
    );

    // Todas las combinaciones de filtros de la lista de usuarios se marcan como
    // obsoletas y se vuelven a pedir: si el administrador edita un nombre o un
    // correo y luego filtra por ese valor, el filtro tiene que encontrar al
    // usuario nuevo, no el que había antes de la edición. La fila que está a la
    // vista ya se ha actualizado en el sitio, pero las combinaciones que están
    // en la caché (las de otros filtros) seguían con los datos anteriores.
    void invalidateUsuarisDependents();
  }

  // Registra un usuari nou: es tanca el diàleg de registre, s'obre el diàleg
  // d'edició del nou usuari (per completar les dades que falten) i es refresca
  // la llista, que ha de mostrar el comptador correcte.
  function handleRegistered(usuari: UsuariResponseDTO) {
    setIsRegisterOpen(false);
    setRegisteredUsuari(usuari);
    setNoticeUsuariId(usuari.id);
    setSelected({ usuari, mode: 'edit' });
    setActionMessage(`S’ha registrat l’usuari ${usuari.numeroSoci ?? usuari.emailPrincipal}.`);
    clearSelection();
    void invalidateUsuarisDependents();
  }

  // Aplica el filtre pel número de soci perquè l'usuari registrat aparegui a
  // la llista encara que no estigui en les pàgines carregades. Els altres
  // filtres es treuen perquè no elixin de la llista.
  function showRegisteredUsuari() {
    if (!registeredUsuari?.numeroSoci) return;
    clearSelection();
    setSearchParams(
      mergeUsuarisFilters(searchParams, {
        ...EMPTY_USUARIS_FILTERS,
        numeroSoci: registeredUsuari.numeroSoci,
      }),
      { preventScrollReset: true },
    );
  }

  // Un usuari promogut a administrador desapareix de les llistes (els admins no
  // s'hi mostren), així que cal tancar el diàleg si estava obert i refrescar les
  // llistes que depenen dels usuaris.
  const promoteMutation = useMutation({
    mutationFn: async (usuari: UsuariResponseDTO) => {
      if (!usuari.firebaseUid) {
        throw new ApiError('L’usuari no té compte de Firebase.', 400);
      }
      return await apiPost<{ message: string }>('/auth/set-admin', { firebaseUid: usuari.firebaseUid });
    },
    onSuccess: async (_result, usuari) => {
      setPendingPromote(null);
      setPromoteError(null);
      setSelected(null);
      setActionMessage(`S’ha promogut ${getUsuariDisplayName(usuari)} a administrador.`);
      await invalidateUsuarisDependents();
    },
    onError: (error: unknown) => {
      setPromoteError(
        error instanceof ApiError ? error.message : 'No s’ha pogut promoure l’usuari a administrador.',
      );
    },
  });

  function requestPromote(usuari: UsuariResponseDTO) {
    setPromoteError(null);
    setPendingPromote(usuari);
  }

  // Degrada un administrador: li treu el rol i torna a la llista d'usuaris com
  // un soci més. El backend no hi posa restriccions.
  const demoteMutation = useMutation({
    mutationFn: async (usuari: UsuariResponseDTO) => {
      if (!usuari.firebaseUid) {
        throw new ApiError('L’usuari no té compte de Firebase.', 400);
      }
      return await apiPost<{ message: string }>('/auth/set-admin', {
        firebaseUid: usuari.firebaseUid,
        admin: false,
      });
    },
    onSuccess: async (resultat) => {
      setPendingDemote(null);
      setDemoteError(null);
      setSelected(null);
      setActionMessage(resultat.message);
      // L'usuari deixa de ser administrador: torna a la llista d'usuaris i
      // canvien els comptadors de les categories.
      await invalidateUsuarisDependents();
    },
    onError: (error: unknown) => {
      setDemoteError(
        error instanceof ApiError ? error.message : 'No s’ha pogut degradar l’administrador.',
      );
    },
  });

  function requestDemote(usuari: UsuariResponseDTO) {
    setDemoteError(null);
    setPendingDemote(usuari);
  }

  const isLoading = usuarisQuery.isLoading || categoriesQuery.isLoading;
  const isEmpty = usuarisQuery.isSuccess && usuaris.length === 0;
  const usuarisErrorMessage = usuarisQuery.error instanceof ApiError
    ? usuarisQuery.error.message
    : 'No s’han pogut carregar els usuaris. Comprova la connexió i torna-ho a provar.';

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-balance text-2xl font-bold text-text md:text-3xl">Usuaris</h1>
          <p className="mt-1 text-sm text-text-secondary">
            {usuarisQuery.isSuccess
              ? hasFilters
                ? `${total} usuaris coincideixen amb els filtres`
                : `${total} usuaris no administradors`
              : 'Gestiona les dades dels usuaris del club.'}
          </p>
          {hasSelection ? (
            <p role="status" aria-live="polite" className="mt-1 text-sm font-medium text-brand-700">
              {selectedCount} usuaris seleccionats
            </p>
          ) : null}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleAssignCategoria}
            disabled={!hasSelection || selectAllMatching || isUpdatingCategoria}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-brand-200 bg-surface px-4 py-2 text-sm font-semibold text-brand-700 shadow-md transition-colors hover:bg-brand-50 focus-visible:ring-2 focus-visible:ring-accent-500 disabled:cursor-not-allowed disabled:opacity-60"
          >
            Assigna categoria
          </button>
          <button
            type="button"
            onClick={() => void handleRemoveCategoria()}
            disabled={!hasSelection || selectAllMatching || isUpdatingCategoria}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-brand-200 bg-surface px-4 py-2 text-sm font-semibold text-brand-700 shadow-md transition-colors hover:bg-brand-50 focus-visible:ring-2 focus-visible:ring-accent-500 disabled:cursor-not-allowed disabled:opacity-60"
          >
            Sense categoria
          </button>
          <button
            type="button"
            onClick={() => setIsFamiliarOpen(true)}
            disabled={!hasSelection || selectAllMatching}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-brand-200 bg-surface px-4 py-2 text-sm font-semibold text-brand-700 shadow-md transition-colors hover:bg-brand-50 focus-visible:ring-2 focus-visible:ring-accent-500 disabled:cursor-not-allowed disabled:opacity-60"
          >
            Assigna familiar
          </button>
          <button
            type="button"
            onClick={() => setIsRegisterOpen(true)}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-brand-500 px-4 py-2 text-sm font-semibold text-white shadow-md transition-colors hover:bg-brand-600 focus-visible:ring-2 focus-visible:ring-accent-500"
          >
            <span aria-hidden="true" className="text-lg leading-none">+</span>
            Registrar
          </button>
        </div>
      </header>

      {selectAllMatching ? (
        <p className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm font-medium text-amber-900">
          Per assignar un familiar o una categoria cal seleccionar els usuaris explícitament: desmarca la casella de la capçalera.
        </p>
      ) : null}

      {actionMessage ? (
        <p role="status" aria-live="polite" className="rounded-xl border border-green-300 bg-green-50 p-3 text-sm font-medium text-green-900">
          {actionMessage}
        </p>
      ) : null}

      {actionError ? (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm leading-6 text-red-800">
          {actionError}
        </p>
      ) : null}

      {registeredUsuari && !registeredVisible ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 p-3">
          <p className="text-sm font-medium text-amber-900">
            L’usuari {registeredUsuari.numeroSoci ?? registeredUsuari.emailPrincipal} no apareix a la llista: no
            coincideix amb els filtres o encara no s’ha carregat.
          </p>
          <div className="flex shrink-0 items-center gap-2">
            {registeredUsuari.numeroSoci ? (
              <button
                type="button"
                onClick={showRegisteredUsuari}
                title="Substitueix els filtres actius pel número de soci d’aquest usuari."
                className="min-h-11 rounded-xl border border-amber-400 bg-surface px-4 text-sm font-semibold text-amber-900 transition-colors hover:bg-amber-100"
              >
                Mostra només aquest usuari
              </button>
            ) : null}
            <button
              type="button"
              aria-label="Tanca l’avís"
              onClick={() => setRegisteredUsuari(null)}
              className="min-h-11 min-w-11 rounded-xl text-2xl leading-none text-amber-800 transition-colors hover:bg-amber-100"
            >
              ×
            </button>
          </div>
        </div>
      ) : null}

      {/* Selector principal d'administradors: per defecte, només els usuaris que
          no ho són (els administradors es filtren al backend). */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <UsuarisAdminSelector
          value={filters.admin}
          onChange={(admin) => handleFiltersChange({ ...filters, admin })}
        />
      </div>

      <UsuarisFilters
        filters={filters}
        cercaInput={filters.cerca}
        numeroSociInput={filters.numeroSoci}
        categories={categoriesQuery.data ?? []}
        today={todayInAppTimeZone()}
        activeCount={activeFilterCount}
        onCercaInputChange={handleCercaChange}
        onNumeroSociInputChange={handleNumeroSociChange}
        onEmailInputChange={handleEmailChange}
        onFiltersChange={handleFiltersChange}
        onClear={handleClearFilters}
      />

      {isLoading ? <LoadingSkeleton rows={5} label="Carregant els usuaris i les categories…" /> : null}

      {usuarisQuery.isError ? (
        <QueryError
          message={usuarisErrorMessage}
          onRetry={() => void usuarisQuery.refetch()}
          isRetrying={usuarisQuery.isRefetching}
        />
      ) : null}

      {categoriesQuery.isError ? (
        <QueryError
          message="No s’han pogut carregar les categories, així que no es podrà mostrar la categoria dels usuaris."
          onRetry={() => void categoriesQuery.refetch()}
          isRetrying={categoriesQuery.isRefetching}
        />
      ) : null}

      {isEmpty ? (
        hasFilters ? (
          <div className="space-y-4">
            <EmptyState
              title="Cap usuari coincideix amb els filtres"
              description="Prova a canviar o netejar els filtres per veure altres usuaris del club."
            />
            <div className="flex justify-center">
              <button
                type="button"
                onClick={handleClearFilters}
                className="min-h-11 rounded-xl border border-brand-200 bg-surface px-4 py-2 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-50"
              >
                Neteja els filtres
              </button>
            </div>
          </div>
        ) : (
          <EmptyState title="No hi ha usuaris per mostrar" description="Els usuaris no administradors apareixeran aquí quan estiguin registrats." />
        )
      ) : null}

      {usuaris.length > 0 ? (
        <>
          <div className="hidden overflow-x-auto rounded-2xl border border-brand-100 bg-surface xl:block">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Usuaris no administradors del club</caption>
              <TableHeader>
                <tr>
                  <th scope="col" className="w-12 px-3 py-3 text-center">
                    <input
                      type="checkbox"
                      className="h-5 w-5 rounded border-brand-300 text-brand-600 focus-visible:ring-2 focus-visible:ring-accent-500"
                      checked={selectAllMatching || allLoadedSelected}
                      ref={(node) => {
                        if (node) node.indeterminate = someLoadedSelected;
                      }}
                      onChange={toggleAll}
                      aria-label="Selecciona tots els usuaris"
                    />
                  </th>
                  <th scope="col" className="w-12 px-2 py-3">
                    <span className="sr-only">Edita</span>
                  </th>
                  <th scope="col" className="px-5 py-3">Usuari</th>
                  <th scope="col" className="px-5 py-3 text-right">Pagaments</th>
                  <th scope="col" className="w-12 px-2 py-3">
                    <span className="sr-only">Rol d’administrador</span>
                  </th>
                  <th scope="col" className="w-12 px-2 py-3">
                    <span className="sr-only">Elimina</span>
                  </th>
                </tr>
              </TableHeader>
              <tbody className="divide-y divide-muted">
                {usuaris.map((usuari) => {
                  const displayName = getUsuariDisplayName(usuari);
                  return (
                    <tr key={usuari.id} className="hover:bg-brand-50/60">
                      <td className="w-12 px-3 py-4 align-middle text-center">
                        <input
                          type="checkbox"
                          className="h-5 w-5 rounded border-brand-300 text-brand-600 focus-visible:ring-2 focus-visible:ring-accent-500"
                          checked={selectAllMatching || selectedIds.includes(usuari.id)}
                          onChange={() => toggleRow(usuari.id)}
                          aria-label={`Selecciona l’usuari ${displayName}`}
                        />
                      </td>
                      <td className="px-2 py-4">
                        <EditIconButton
                          label={`Edita l’usuari ${displayName}`}
                          onClick={() => setSelected({ usuari, mode: 'edit' })}
                        />
                      </td>
                      <th scope="row" className="p-0 font-normal">
                        <button
                          type="button"
                          onClick={() => setSelected({ usuari, mode: 'view' })}
                          aria-label={`Mostra totes les dades de ${displayName}`}
                          className="flex min-h-20 w-full items-center gap-4 px-5 py-3 text-left"
                        >
                          <UsuariAvatar usuari={usuari} />
                          <span className="min-w-0">
                            <span className="block break-words font-semibold text-text">{displayName}</span>
                            <span className="mt-1 block break-words text-xs font-normal text-text-secondary">{getSecondaryLine(usuari)}</span>
                          </span>
                        </button>
                      </th>
                      <td className="w-24 px-2 py-4">
                        <div className="flex items-center justify-end gap-1">
                          <PaymentsIconButton
                            label={`Mostra els pagaments de ${displayName}`}
                            onClick={() => setPagamentsUsuari(usuari)}
                          />
                          <PaymentsPageIconButton
                            label={`Vés als pagaments de ${displayName} a la pàgina de pagaments`}
                            onClick={() => goToPagamentsPage(usuari)}
                          />
                        </div>
                      </td>
                      <td className="w-12 px-2 py-4 align-middle">
                        {usuari.admin ? (
                          <DemoteAdminButton usuari={usuari} onClick={() => requestDemote(usuari)} />
                        ) : (
                          <PromoteAdminButton usuari={usuari} onClick={() => requestPromote(usuari)} />
                        )}
                      </td>
                      <td className="w-12 px-2 py-4 align-middle">
                        <DeleteIconButton
                          label={`Elimina l’usuari ${displayName}`}
                          onClick={() => setPendingDelete(usuari)}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <ul className="space-y-3 xl:hidden">
            {usuaris.map((usuari) => {
              const displayName = getUsuariDisplayName(usuari);
              return (
                <li key={usuari.id} className="rounded-2xl border border-brand-100 bg-surface p-3">
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      className="h-5 w-5 shrink-0 rounded border-brand-300 text-brand-600 focus-visible:ring-2 focus-visible:ring-accent-500"
                      checked={selectAllMatching || selectedIds.includes(usuari.id)}
                      onChange={() => toggleRow(usuari.id)}
                      aria-label={`Selecciona l’usuari ${displayName}`}
                    />
                    <button
                      type="button"
                      onClick={() => setSelected({ usuari, mode: 'view' })}
                      aria-label={`Mostra totes les dades de ${displayName}`}
                      className="flex min-h-16 min-w-0 flex-1 items-center gap-3 rounded-xl px-1 py-2 text-left hover:bg-brand-50"
                    >
                      <UsuariAvatar usuari={usuari} />
                      <span className="min-w-0">
                        <span className="block break-words font-semibold text-text">{displayName}</span>
                        <span className="block break-words text-xs text-text-secondary">{getSecondaryLine(usuari)}</span>
                      </span>
                    </button>
                  </div>
                  {/* Les accions van a la seva pròpia fila: al mòbil, quatre
                      botons d'44 px al costat del nom l'escurçaven massa. */}
                  <div className="mt-2 flex flex-wrap items-center justify-end gap-1 border-t border-muted pt-2">
                    <EditIconButton
                      label={`Edita l’usuari ${displayName}`}
                      onClick={() => setSelected({ usuari, mode: 'edit' })}
                    />
                    <PaymentsIconButton
                      label={`Mostra els pagaments de ${displayName}`}
                      onClick={() => setPagamentsUsuari(usuari)}
                    />
                    <PaymentsPageIconButton
                      label={`Vés als pagaments de ${displayName} a la pàgina de pagaments`}
                      onClick={() => goToPagamentsPage(usuari)}
                    />
                    {usuari.admin ? (
                      <DemoteAdminButton usuari={usuari} onClick={() => requestDemote(usuari)} />
                    ) : (
                      <PromoteAdminButton usuari={usuari} onClick={() => requestPromote(usuari)} />
                    )}
                    <DeleteIconButton
                      label={`Elimina l’usuari ${displayName}`}
                      onClick={() => setPendingDelete(usuari)}
                    />
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="space-y-3">
            {/* Sentinel: marca el final de la llista per carregar la pàgina següent. */}
            <div ref={sentinelRef} aria-hidden="true" className="h-px w-full" />

            <p role="status" aria-live="polite" className="sr-only">
              {isFetchingNextPage ? 'S’estan carregant més usuaris…' : ''}
            </p>

            {isFetchingNextPage ? (
              <LoadingSkeleton rows={2} label="Carregant més usuaris…" />
            ) : null}

            {usuarisQuery.isFetchNextPageError ? (
              <QueryError
                message="No s’han pogut carregar més usuaris. Torna-ho a provar per continuar la llista."
                onRetry={() => void fetchNextPage()}
                isRetrying={isFetchingNextPage}
              />
            ) : null}

            {hasNextPage && !usuarisQuery.isFetchNextPageError ? (
              <button
                type="button"
                onClick={() => void fetchNextPage()}
                disabled={isFetchingNextPage}
                className="min-h-11 w-full rounded-xl border border-brand-200 bg-surface px-4 py-3 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-50 disabled:cursor-wait disabled:opacity-60"
              >
                {isFetchingNextPage ? 'Carregant…' : 'Carrega més usuaris'}
              </button>
            ) : null}

            {!hasNextPage ? (
              <p className="text-center text-sm text-text-secondary">Has arribat al final de la llista.</p>
            ) : null}
          </div>
        </>
      ) : null}

      {pendingPromote ? (
        <ConfirmDialog
          title="Promoure a administrador"
          message={
            <>
              <p>
                Vols promoure{' '}
                <strong className="text-text">
                  {pendingPromote.numeroSoci ?? pendingPromote.emailPrincipal}
                </strong>
                {pendingPromote.nom ? ` (${getUsuariDisplayName(pendingPromote)})` : ''} a administrador?
              </p>
              <ul className="mt-2 list-disc pl-5">
                <li>Deixarà d’aparèixer a la llista d’usuaris i al recompte de les categories.</li>
                <li>No se li generaran rebuts: els administradors no es cobren.</li>
                <li>El canvi arribarà al seu compte de Google quan renovi el tòken (aproximadament una hora).</li>
              </ul>
              {promoteError ? (
                <p
                  role="alert"
                  className="mt-3 rounded-xl border border-red-300 bg-red-50 p-3 text-sm font-medium text-red-900"
                >
                  {promoteError}
                </p>
              ) : null}
            </>
          }
          confirmLabel="Promou a administrador"
          isPending={promoteMutation.isPending}
          onConfirm={() => promoteMutation.mutate(pendingPromote)}
          onCancel={() => {
            setPendingPromote(null);
            setPromoteError(null);
          }}
        />
      ) : null}

      {pendingDemote ? (
        <ConfirmDialog
          title="Degradar l’administrador"
          message={
            <>
              <p>
                Vols deixar de ser administrador{' '}
                <strong className="text-text">
                  {pendingDemote.numeroSoci ?? pendingDemote.emailPrincipal}
                </strong>
                {pendingDemote.nom ? ` (${getUsuariDisplayName(pendingDemote)})` : ''}?
              </p>
              <ul className="mt-2 list-disc pl-5">
                <li>Tornarà a aparèixer a la llista d’usuaris i es podrà facturar.</li>
                <li>Es podrà tornar a promoure a administrador quan vulguis.</li>
              </ul>
              {demoteError ? (
                <p
                  role="alert"
                  className="mt-3 rounded-xl border border-red-300 bg-red-50 p-3 text-sm font-medium text-red-900"
                >
                  {demoteError}
                </p>
              ) : null}
            </>
          }
          confirmLabel="Degrada l’administrador"
          isPending={demoteMutation.isPending}
          onConfirm={() => demoteMutation.mutate(pendingDemote)}
          onCancel={() => {
            setPendingDemote(null);
            setDemoteError(null);
          }}
        />
      ) : null}

      {pendingDelete ? (
        <ConfirmDialog
          title="Eliminar l’usuari"
          message={
            <>
              <p>
                Vols eliminar l’usuari{' '}
                <strong className="text-text">{pendingDelete.numeroSoci ?? pendingDelete.emailPrincipal}</strong>
                {pendingDelete.nom ? ` (${getUsuariDisplayName(pendingDelete)})` : ''}? L’operació no es pot
                desfer.
              </p>
              <ul className="mt-2 list-disc pl-5">
                <li>Se’n esborraran els pagaments associats.</li>
                <li>Els usuaris que el tenen com a familiar perdran aquesta relació.</li>
                {pendingDelete.firebaseUid ? (
                  <li> també s’eliminarà el seu compte de Google.</li>
                ) : null}
              </ul>
            </>
          }
          confirmLabel="Elimina l’usuari"
          cancelLabel="Cancel·la"
          isPending={isDeleting}
          destructive
          onConfirm={() => void confirmDelete()}
          onCancel={() => setPendingDelete(null)}
        />
      ) : null}

      {categoriaDialogMode ? (
        <UsuariCategoriaDialog
          mode={categoriaDialogMode}
          usuaris={selectedUsuaris}
          categories={categoriesQuery.data ?? []}
          onClose={() => setCategoriaDialogMode(null)}
          onApplied={(message) => {
            setCategoriaDialogMode(null);
            setActionMessage(message);
            clearSelection();
            void invalidateUsuarisDependents();
          }}
        />
      ) : null}

      {isFamiliarOpen ? (
        <UsuariFamiliarDialog
          usuariIds={selectedIds}
          onClose={() => setIsFamiliarOpen(false)}
          onAssigned={(message) => {
            setIsFamiliarOpen(false);
            setActionMessage(message);
            clearSelection();
            // Igual que al editar: todas las combinaciones de filtros se
            // vuelven a pedir, para que ningún filtro se quede con los datos
            // anteriores.
            void invalidateUsuarisDependents();
          }}
        />
      ) : null}

      {isRegisterOpen ? (
        <UsuariRegisterDialog
          onClose={() => setIsRegisterOpen(false)}
          onRegistered={handleRegistered}
        />
      ) : null}

      {pagamentsUsuari ? (
        <UsuariPagamentsDialog
          usuari={pagamentsUsuari}
          categoryName={getCategoryName(pagamentsUsuari)}
          onClose={() => setPagamentsUsuari(null)}
        />
      ) : null}

      {selected ? (
        <UsuariDialog
          key={`${selected.usuari.id}-${selected.mode}`}
          usuari={selected.usuari}
          categoryName={getCategoryName(selected.usuari)}
          initialMode={selected.mode}
          notice={
            noticeUsuariId === selected.usuari.id
              ? 'Usuari registrat correctament. Ara pots completar les dades que falten.'
              : null
          }
          onClose={() => {
            setSelected(null);
            setNoticeUsuariId(null);
          }}
          onUpdated={handleUpdated}
          onRequestPromote={requestPromote}
          onRequestDemote={requestDemote}
        />
      ) : null}
    </div>
  );
}
