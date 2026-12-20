// Typed event bus. Handlers run in subscription order; one that throws is reported and does not stop the others.
export type Handler<T> = (payload: T) => void;
export function createBus<M extends Record<string, unknown>>(onError: (e: unknown, type: keyof M) => void = () => {}) {
	const map = new Map<keyof M, Set<Handler<never>>>();
	return {
		on<K extends keyof M>(type: K, h: Handler<M[K]>): () => void {
			let set = map.get(type); if (!set) map.set(type, (set = new Set()));
			set.add(h as Handler<never>);
			return () => { set!.delete(h as Handler<never>); };
		},
		emit<K extends keyof M>(type: K, payload: M[K]): void {
			for (const h of [...(map.get(type) ?? [])]) { try { (h as unknown as Handler<M[K]>)(payload); } catch (e) { onError(e, type); } }
		},
		clear(): void { map.clear(); },
	};
}
