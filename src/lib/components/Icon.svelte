<script lang="ts" module>
	const PATHS = {
		home: 'M4 11 12 4l8 7M6 9.5V20h4.5v-5h3v5H18V9.5',
		live: 'M12 12h.01M8.5 15.5a5 5 0 0 1 0-7M15.5 8.5a5 5 0 0 1 0 7M5.6 18.4a9 9 0 0 1 0-12.8M18.4 5.6a9 9 0 0 1 0 12.8',
		plan: 'M5 6h14v14H5zM5 10h14M9 4v4M15 4v4M9 14h6',
		groups: 'M4 5h16v14H4zM4 10h16M4 14.5h16M10 10v9',
		ko: 'M4 5h5v6h5M4 17h5v-6M14 11h6',
		stats: 'M5 20V11M12 20V4M19 20v-6',
		players: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM2.5 20a6.5 6.5 0 0 1 13 0M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14a6.5 6.5 0 0 1 3.5 6',
		search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM16.2 16.2 21 21',
		next: 'm9 5 7 7-7 7'
	};
	export type IconName = keyof typeof PATHS;
</script>

<script lang="ts">
	let { name, size = 24 }: { name: IconName; size?: number } = $props();
</script>

<svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
	<path d={PATHS[name]} fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
</svg>

<style>
	svg {
		flex-shrink: 0;
		display: block;
	}
	path {
		vector-effect: non-scaling-stroke;
	}
</style>
