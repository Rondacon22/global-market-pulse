/** World country shapes (Natural Earth 110m via world-atlas), cleaned up for Leaflet. */
import { feature } from 'topojson-client';
import world from 'world-atlas/countries-110m.json';

export const GEO = feature(world, world.objects.countries);
// Drop Antarctica and unwrap rings that cross the antimeridian (Russia, Fiji) so
// Leaflet doesn't draw stripes across the whole map.
GEO.features = GEO.features.filter((f) => f.id !== '010');
GEO.features.forEach((f) => {
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  polys.forEach((poly) => poly.forEach((ring) => {
    let crosses = false;
    for (let i = 1; i < ring.length; i += 1) if (Math.abs(ring[i][0] - ring[i - 1][0]) > 180) crosses = true;
    if (crosses) ring.forEach((pt) => { if (pt[0] < 0) pt[0] += 360; });
  }));
});
