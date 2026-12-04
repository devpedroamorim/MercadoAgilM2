import { Marketplace } from "../services/Marketplace.js";
import { carregarSeed } from "../data/seed.js";
import { iniciarMenu } from "./menu.js";

const marketplace = new Marketplace();

const errosDeCarga = carregarSeed(marketplace);
if (errosDeCarga.length) {
  console.warn("Avisos ao carregar os dados de exemplo:", errosDeCarga);
}

await iniciarMenu(marketplace);
