export const drawnAhead = (): void => document.addEventListener("prerenderingchange", () => dispatchEvent(new StorageEvent("storage")));
