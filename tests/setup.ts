/**
 * Node 22+ 는 `localStorage` 전역을 실험적으로 정의하지만 `--localstorage-file`
 * 옵션이 없으면 undefined 다. Vitest 0.34 의 jsdom 환경은 이미 존재하는 전역 키를
 * 덮어쓰지 않으므로 jsdom 의 저장소가 테스트로 전달되지 않는다.
 *
 * 테스트에서만 쓰는 최소 인메모리 저장소를 주입한다. 실제 브라우저 동작과
 * 무관하며, 각 테스트 파일마다 새 저장소가 만들어진다.
 */
const createStorage = (): Storage => {
  const data = new Map<string, string>();

  return {
    get length() {
      return data.size;
    },
    clear() {
      data.clear();
    },
    getItem(key: string) {
      return data.has(key) ? (data.get(key) as string) : null;
    },
    key(index: number) {
      return [...data.keys()][index] ?? null;
    },
    removeItem(key: string) {
      data.delete(key);
    },
    setItem(key: string, value: string) {
      data.set(String(key), String(value));
    },
  } as Storage;
};

const hasRealStorage = () => {
  try {
    const storage = globalThis.localStorage;
    return (
      typeof storage !== 'undefined' &&
      typeof globalThis.Storage !== 'undefined' &&
      storage instanceof globalThis.Storage
    );
  } catch {
    return false;
  }
};

if (!hasRealStorage()) {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: createStorage(),
  });
}
