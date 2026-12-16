require([
  "esri/Map",
  "esri/WebMap",
  "esri/views/MapView",
  "esri/layers/FeatureLayer",
  "esri/widgets/Locate",
  "esri/widgets/Search"
], function (Map, WebMap, MapView, FeatureLayer, Locate, Search) {
  const container = document.getElementById("viewDiv");
  const { layerUrl, webmapId } = container.dataset;
  const map = webmapId
    ? new WebMap({ portalItem: { id: webmapId } })
    : new Map({ basemap: "gray-vector" });

  const parkingLayer = new FeatureLayer({
    objectIdField: "ObjectID", geometryType: "point", spatialReference: {wkid:4326},
    fields: [{name:"ObjectID",type:"oid"}, ...["PARKING","PARKTYPE","COST","NOTE"].map(name=>({name,type:"string"}))],
    source: ["中山示範店","松山示範店","信義示範店"].map((name,i)=>({
      geometry:{type:"point",longitude:121.52+i*.02,latitude:25.05-i*.005},
      attributes:{ObjectID:i+1,PARKING:name,PARKTYPE:"虛構商家",COST:"預約制",NOTE:"僅供功能展示，非實際店址"}
    })),
    title: "示範商家",
    outFields: ["PARKING", "PARKTYPE", "COST", "NOTE"],
    popupTemplate: {
      title: "{PARKING}",
      content: "<b>商家：</b> {PARKTYPE}<br><b>服務：</b> {COST}<br><b>備註：</b> {NOTE}"
    },
    renderer: {
      type: "simple",
      symbol: {
        type: "simple-marker",
        color: "white",
        outline: { color: [255, 186, 117], width: 2 }
      }
    },
    labelingInfo: [{
      labelExpressionInfo: { expression: "$feature.PARKING" },
      labelPlacement: "above-center",
      symbol: {
        type: "text",
        color: "#3c3c3c",
        haloColor: "#f0f0f0",
        haloSize: 1.5,
        font: { size: 12 }
      }
    }]
  });
  map.add(parkingLayer);

  const view = new MapView({
    container,
    map,
    ...(!webmapId && { center: [121.539, 25.039], zoom: 12 })
  });

  const locate = new Locate({
    view,
    useHeadingEnabled: false,
    goToOverride(mapView, options) {
      options.target.scale = webmapId ? 1500 : 3000;
      return mapView.goTo(options.target);
    }
  });
  view.ui.add(locate, "top-left");

  const search = new Search({
    view,
    includeDefaultSources: false,
    sources: [{
      layer: parkingLayer,
      searchFields: ["PARKING"],
      displayField: "PARKING",
      name: "示範商家",
      placeholder: "輸入商家名稱",
      exactMatch: false,
      outFields: ["PARKING", "PARKTYPE", "COST", "NOTE"],
      popupTemplate: parkingLayer.popupTemplate
    }]
  });
  view.ui.add(search, "top-right");
});

