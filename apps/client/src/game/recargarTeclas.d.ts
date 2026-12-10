export function recargarTeclas(babylon: Record<string, unknown>, teclado: unknown, opciones?: { alPoner?: () => void }): { terminado: boolean; update(dt: number): void; cancelar(): void };
