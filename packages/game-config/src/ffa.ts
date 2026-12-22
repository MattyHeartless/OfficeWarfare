export const ffaMaps = ['office-tower', 'balneario', 'vecindario', 'escritorios', 'corporate-floor-practice'] as const;
/** El mapa de «Corre por tu nómina» no se ofrece en Todos contra todos. */
export const payrollMaps = ['nomina'] as const;
export const lobbyMaps = [...ffaMaps, ...payrollMaps] as const;
export const huntMaps = ['office-tower-props', 'balneario-props'] as const;
export const ffaChoices = { durationSeconds: [180, 300, 600, 900], eliminationLimit: [10, 25, 50, 100] } as const;
export interface FfaSettings { mapId: typeof lobbyMaps[number]; durationSeconds: number; eliminationLimit: number; meleeOnly: boolean; /** Solo «Corre por tu nómina»: cuántos bots corren con la gente. */ bots: number }
export type FfaSettingsChange = { [K in keyof FfaSettings]?: FfaSettings[K] | undefined };
export const defaultFfaSettings: FfaSettings = { mapId: 'office-tower', durationSeconds: 300, eliminationLimit: 25, meleeOnly: false, bots: 0 };
export const ffaConfig = { minPlayers: 2, countdownSeconds: 3, loadingSeconds: 60 } as const;
