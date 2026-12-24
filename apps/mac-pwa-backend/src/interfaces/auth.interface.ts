import type {
    GoogleLoginDTO,
    OperacioUsuariResponseDTO,
    SetAdminDTO,
    UsuariResponseDTO,
} from 'shared';

export interface IAuthService {
    iniciarSessioGoogle(dto: GoogleLoginDTO): Promise<UsuariResponseDTO>;
    tancarSessio(firebaseUid: string): Promise<OperacioUsuariResponseDTO>;
    setAdmin(dto: SetAdminDTO): Promise<string>;
}
