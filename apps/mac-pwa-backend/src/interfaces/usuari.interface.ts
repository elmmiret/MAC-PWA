import type {
    MeUsuariResponseDTO,
    OperacioUsuariResponseDTO,
    PaginatedUsuarisResponseDTO,
    RegistrarUsuariDTO,
    SetFamiliarDTO,
    UpdateUsuariDTO,
    UsuarisPaginatsFiltersDTO,
    UsuariResponseDTO,
} from 'shared';

export interface IUsuariService {
    actualitzarUsuari(id: string, dto: UpdateUsuariDTO): Promise<UsuariResponseDTO>;
    registrarUsuari(dto: RegistrarUsuariDTO): Promise<UsuariResponseDTO>;
    obtenirUsuariPerId(id: string): Promise<UsuariResponseDTO>;
    obtenirUsuariPerFirebaseId(firebaseUid: string): Promise<UsuariResponseDTO>;
    obtenirUsuariAutenticat(firebaseUid: string): Promise<MeUsuariResponseDTO>;
    obtenirTotsElsUsuaris(): Promise<UsuariResponseDTO[]>;
    obtenirUsuarisPaginats(params: {
        limit: number;
        cursor?: string | undefined;
        filters: UsuarisPaginatsFiltersDTO;
    }): Promise<PaginatedUsuarisResponseDTO>;
    setEntrenador(id: string, entrenador: boolean): Promise<UsuariResponseDTO>;
    setFamiliar(familiarId: string, dto: SetFamiliarDTO): Promise<OperacioUsuariResponseDTO>;
    eliminarUsuari(targetId: string, actorIsAdmin: boolean): Promise<OperacioUsuariResponseDTO>;
}
