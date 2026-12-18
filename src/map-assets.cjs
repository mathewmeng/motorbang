const fs=require('node:fs')
fs.mkdirSync('assets',{recursive:true})
for(const [module,file,name] of [
 ['maplibre-gl','dist/maplibre-gl.js','maplibre-5.12.js'],
 ['maplibre-gl','LICENSE.txt','maplibre-LICENSE.txt'],
 ['@maplibre/maplibre-gl-leaflet','leaflet-maplibre-gl.js','bridge-0.1.4.js'],
 ['@maplibre/maplibre-gl-leaflet','LICENSE','bridge-LICENSE.txt']
])fs.copyFileSync('node_modules/'+module+'/'+file,'assets/'+name)
