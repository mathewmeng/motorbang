const t=require('taiwan-atlas/towns-10t.json')
module.exports=[t.transform,t.arcs,t.objects.towns.geometries.map(g=>[g.properties.COUNTYNAME,g.properties.TOWNNAME,g.type==='Polygon'?[g.arcs]:g.arcs])]
