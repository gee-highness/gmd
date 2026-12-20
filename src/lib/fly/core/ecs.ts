// A small entity-component store: entities are numbers, components live in one map per kind, queries walk the smallest map.
export type Entity = number;
export interface Kind<T> { readonly name: string; readonly store: Map<Entity, T> }
export function createWorld() {
	let next = 1; const alive = new Set<Entity>(), kinds: Kind<unknown>[] = [];
	return {
		define<T>(name: string): Kind<T> { const k: Kind<T> = { name, store: new Map() }; kinds.push(k as Kind<unknown>); return k; },
		spawn(): Entity { const e = next++; alive.add(e); return e; },
		despawn(e: Entity): void { alive.delete(e); for (const k of kinds) k.store.delete(e); },
		add<T>(e: Entity, k: Kind<T>, value: T): T { if (!alive.has(e)) throw new Error(`no entity ${e}`); k.store.set(e, value); return value; },
		get<T>(e: Entity, k: Kind<T>): T | undefined { return k.store.get(e); },
		/** Entities that have every listed component. */
		query(...ks: Kind<unknown>[]): Entity[] {
			if (!ks.length) return [...alive];
			const [small, ...rest] = [...ks].sort((a, b) => a.store.size - b.store.size);
			return [...small.store.keys()].filter((e) => rest.every((k) => k.store.has(e)));
		},
		get size() { return alive.size; },
	};
}
