export interface EngineChoice<T> { readonly engine: T; readonly backend: 'WebGPU' | 'WebGL2'; readonly fallback: string | null }
export async function selectEngine<T>(preferWebGL: boolean, gpu: () => Promise<T>, gl: () => T): Promise<EngineChoice<T>> {
  let fallback: string | null = null;
  if (!preferWebGL) {
    try { return { engine: await gpu(), backend: 'WebGPU', fallback: null }; }
    catch (error) { fallback = error instanceof Error ? error.message : String(error); console.warn('WebGPU no disponible; se intentará WebGL2.', error); }
  }
  return { engine: gl(), backend: 'WebGL2', fallback };
}
