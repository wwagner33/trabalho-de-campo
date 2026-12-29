"use client";

// Mapa do monitoramento (plano, seção 6.4): municípios da pesquisa coloridos pelo percentual da meta e um ponto por
// formulário, agrupados quando próximos. Leaflet com o mapa de fundo do OpenStreetMap, com a atribuição exigida
// pela política de uso dos servidores de mapas (OSMF, ADR 0009). Só roda no navegador (carregado sem SSR).
//
// Padrão Adaptador: `Agrupador` esconde o supercluster; o resto do componente só pede "o que desenhar nesta vista".
// Os pontos vão para um canvas (um só elemento para centenas de pontos); só os agrupamentos e os pontos com sinal
// de qualidade são elementos da página, com o número ou o símbolo "!" por escrito e um nome completo para leitores
// de tela, nunca só a cor. Um agrupamento que contém formulários com sinal ganha um selo "!".

import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef, useState } from "react";
import Supercluster from "supercluster";
import {
  classeDoPercentual,
  CLASSES,
  COR,
  formularios,
  numero,
  percentual,
  quando,
  type MunicipioDoPainel,
  type Ponto,
  type PropriedadesDoPonto,
} from "@/lib/monitoramento";

type Malha = GeoJSON.FeatureCollection<GeoJSON.Polygon | GeoJSON.MultiPolygon, { codigo: number; nome: string }>;
type Item = { tipo: "grupo"; lat: number; lon: number; quantos: number; sinais: number; zoom: number } | { tipo: "ponto"; ponto: Ponto };

class Agrupador {
  private indice = new Supercluster<PropriedadesDoPonto & { id: string }, { sinais: number }>({
    radius: 56,
    maxZoom: 15,
    map: (p) => ({ sinais: p.sinais.length ? 1 : 0 }),
    reduce: (soma, p) => {
      soma.sinais += p.sinais;
    },
  });
  private porId = new Map<string, Ponto>();

  constructor(pontos: Ponto[]) {
    for (const p of pontos) this.porId.set(p.id, p);
    this.indice.load(pontos.map((p) => ({ ...p, properties: { ...p.properties, id: p.id } })));
  }

  naVista(limites: L.LatLngBounds, zoom: number): Item[] {
    const caixa: [number, number, number, number] = [limites.getWest(), limites.getSouth(), limites.getEast(), limites.getNorth()];
    return this.indice.getClusters(caixa, Math.round(zoom)).map((f) => {
      const [lon, lat] = f.geometry.coordinates;
      if ("cluster" in f.properties && f.properties.cluster)
        return {
          tipo: "grupo",
          lat,
          lon,
          quantos: f.properties.point_count,
          sinais: f.properties.sinais,
          zoom: this.indice.getClusterExpansionZoom(f.properties.cluster_id),
        };
      return { tipo: "ponto", ponto: this.porId.get((f.properties as { id: string }).id)! };
    });
  }
}

const OSM = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const ATRIBUICAO = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · Limites: IBGE';

function elemento(tag: string, texto?: string, classe?: string): HTMLElement {
  const e = document.createElement(tag);
  if (texto !== undefined) e.textContent = texto;
  if (classe) e.className = classe;
  return e;
}

/** Conteúdo do balão de um ponto, montado com textContent: nomes vêm da API e não são HTML. */
function balao(p: Ponto, linkDoEnvio: (id: string) => string): HTMLElement {
  const caixa = elemento("div", undefined, "space-y-1 text-sm");
  caixa.append(elemento("strong", p.properties.coletor, "block"));
  caixa.append(elemento("span", `${quando(p.properties.quando)} · ${p.properties.municipio}`, "block"));
  caixa.append(elemento("span", p.properties.situacao, "block"));
  for (const s of p.properties.sinais) caixa.append(elemento("span", `⚠ ${s}`, "block font-semibold"));
  const link = elemento("a", "Abrir o formulário", "block font-semibold underline") as HTMLAnchorElement;
  link.href = linkDoEnvio(p.id);
  caixa.append(link);
  return caixa;
}

/** Deslocamento de camada dos pontos com sinal (o Leaflet empilha os marcadores pela latitude). */
const SOBRE_OS_GRUPOS = 1000;

function icone(texto: string, classe: string, tamanho: number, comSinal = false): L.DivIcon {
  const e = elemento("span", texto, classe);
  e.style.width = e.style.height = `${tamanho}px`;
  if (comSinal) e.append(elemento("span", "!", "mapa-sinal mapa-grupo-sinal"));
  return L.divIcon({ html: e, className: "", iconSize: [tamanho, tamanho] });
}

/** Marcador com nome completo: o Leaflet o torna um botão focável, e o nome vem do rótulo, não do número. */
function marcador(lat: number, lon: number, icon: L.DivIcon, rotulo: string, zIndexOffset = 0): L.Marker {
  return L.marker([lat, lon], { icon, title: rotulo, zIndexOffset }).on("add", (e) =>
    (e.target as L.Marker).getElement()?.setAttribute("aria-label", rotulo),
  );
}

export default function Mapa({
  municipios,
  pontos,
  selecionado,
  aoSelecionar,
  linkDoEnvio,
}: {
  municipios: MunicipioDoPainel[];
  pontos: Ponto[] | undefined;
  selecionado: number | null;
  aoSelecionar: (codigo: number | null) => void;
  linkDoEnvio: (id: string) => string;
}) {
  const caixa = useRef<HTMLDivElement>(null);
  const mapa = useRef<L.Map | null>(null);
  const camadas = useRef<{ municipios?: L.GeoJSON; marcas: L.LayerGroup } | null>(null);
  const enquadrado = useRef<number | null | undefined>(undefined);
  const aoSelecionarRef = useRef(aoSelecionar);
  const linkRef = useRef(linkDoEnvio);
  const [malha, setMalha] = useState<Malha>();
  const [falhou, setFalhou] = useState(false);
  const [visiveis, setVisiveis] = useState(0);

  useEffect(() => {
    aoSelecionarRef.current = aoSelecionar;
    linkRef.current = linkDoEnvio;
  }, [aoSelecionar, linkDoEnvio]);

  // O mapa, uma vez.
  useEffect(() => {
    if (!caixa.current) return;
    const m = L.map(caixa.current, {
      renderer: L.canvas({ tolerance: 6 }), // área de toque de 24 px em volta de cada ponto
      center: [-5.2, -39.5],
      zoom: 7,
      scrollWheelZoom: true,
      zoomControl: false,
    });
    L.control.zoom({ zoomInTitle: "Aproximar", zoomOutTitle: "Afastar" }).addTo(m);
    L.tileLayer(OSM, { maxZoom: 19, attribution: ATRIBUICAO }).addTo(m);
    mapa.current = m;
    camadas.current = { marcas: L.layerGroup().addTo(m) };
    return () => {
      m.remove();
      mapa.current = null;
      camadas.current = null;
    };
  }, []);

  useEffect(() => {
    fetch("/geo/municipios-ce.json")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then(setMalha)
      .catch(() => setFalhou(true));
  }, []);

  // Municípios da pesquisa, coloridos pela classe do percentual da meta.
  useEffect(() => {
    const m = mapa.current;
    if (!m || !malha || !camadas.current) return;
    const porCodigo = new Map(municipios.map((x) => [x.codigo, x]));
    camadas.current.municipios?.remove();
    const daPesquisa: Malha = { ...malha, features: malha.features.filter((f) => porCodigo.has(f.properties.codigo)) };
    const camada = L.geoJSON(daPesquisa, {
      style: (f) => {
        const x = porCodigo.get(f!.properties.codigo)!;
        const classe = classeDoPercentual(x.recebidos, x.percentual);
        const escolhido = x.codigo === selecionado;
        return {
          color: escolhido ? COR.ponto : COR.contorno,
          weight: escolhido ? 3 : 1,
          dashArray: classe === null ? "4 4" : undefined,
          fillColor: classe === null ? "#ffffff" : CLASSES[classe].cor,
          fillOpacity: classe === null ? 0.15 : 0.6,
        };
      },
      onEachFeature: (f, camadaDoMunicipio) => {
        const x = porCodigo.get(f.properties.codigo)!;
        camadaDoMunicipio.bindTooltip(
          elemento("span", `${x.nome}: ${numero(x.recebidos)} de ${numero(x.meta)} (${percentual(x.percentual)})`),
          { sticky: true },
        );
        camadaDoMunicipio.on("click", () => aoSelecionarRef.current(x.codigo === selecionado ? null : x.codigo));
      },
    }).addTo(m);
    camada.bringToBack();
    camadas.current.municipios = camada;
    // Enquadra na primeira vez e a cada troca do município escolhido; a atualização periódica não move o mapa.
    if (enquadrado.current !== selecionado && camada.getLayers().length) {
      const escolhido =
        selecionado === null
          ? undefined
          : (camada.getLayers() as L.Polygon[]).find(
              (l) => (l.feature as GeoJSON.Feature<GeoJSON.Geometry, { codigo: number }>).properties.codigo === selecionado,
            );
      m.fitBounds((escolhido ?? camada).getBounds(), { padding: [16, 16] });
      enquadrado.current = selecionado;
    }
  }, [malha, municipios, selecionado]);

  // Pontos e agrupamentos da vista atual; refeitos ao mover o mapa e a cada atualização dos dados.
  useEffect(() => {
    const m = mapa.current;
    const grupo = camadas.current?.marcas;
    if (!m || !grupo || !pontos) return;
    const agrupador = new Agrupador(pontos);
    const desenhar = () => {
      grupo.clearLayers();
      const itens = agrupador.naVista(m.getBounds().pad(0.2), m.getZoom());
      for (const item of itens) {
        if (item.tipo === "grupo") {
          const tamanho = Math.round(28 + 10 * Math.log10(item.quantos));
          const rotulo = `${formularios(item.quantos)} agrupados${item.sinais ? `, ${item.sinais} com sinal de qualidade` : ""}`;
          marcador(item.lat, item.lon, icone(numero(item.quantos), "mapa-grupo", tamanho, item.sinais > 0), rotulo)
            .on("click", () => m.setView([item.lat, item.lon], item.zoom))
            .addTo(grupo);
          continue;
        }
        const [lon, lat] = item.ponto.geometry.coordinates;
        const conteudo = () => balao(item.ponto, linkRef.current);
        if (item.ponto.properties.sinais.length) {
          // Acima dos agrupamentos: perto da divisa, o ícone de um agrupamento vizinho cobriria o ponto e o toque.
          const rotulo = `Formulário com sinal de qualidade: ${item.ponto.properties.sinais.join("; ")}`;
          marcador(lat, lon, icone("!", "mapa-sinal", 22), rotulo, SOBRE_OS_GRUPOS)
            .bindPopup(conteudo)
            .addTo(grupo);
        } else {
          L.circleMarker([lat, lon], { radius: 6, color: "#ffffff", weight: 2, fillColor: COR.ponto, fillOpacity: 1 })
            .bindPopup(conteudo)
            .addTo(grupo);
        }
      }
      setVisiveis(itens.length);
    };
    desenhar();
    m.on("moveend", desenhar);
    return () => {
      m.off("moveend", desenhar);
    };
  }, [pontos]);

  return (
    <>
      {falhou && <p className="mb-2">Os contornos dos municípios não puderam ser carregados. Os números estão na tabela por município.</p>}
      <div
        ref={caixa}
        className="mapa-monitoramento h-[26rem] w-full rounded-lg sm:h-[32rem]"
        role="region"
        aria-label={`Mapa com ${formularios(pontos?.length ?? 0)} com localização`}
        data-pontos={pontos?.length ?? 0}
        data-visiveis={visiveis}
      />
    </>
  );
}
