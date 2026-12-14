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
    url: layerUrl,
    title: "重機停車場",
    outFields: ["PARKING", "PARKTYPE", "COST", "NOTE"],
    popupTemplate: {
      title: "{PARKING}",
      content: "<b>類型：</b> {PARKTYPE}<br><b>費用：</b> {COST}<br><b>備註：</b> {NOTE}"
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
      name: "重機停車場",
      placeholder: "輸入停車場名稱",
      exactMatch: false,
      outFields: ["PARKING", "PARKTYPE", "COST", "NOTE"],
      popupTemplate: parkingLayer.popupTemplate
    }]
  });
  view.ui.add(search, "top-right");
});
