// SDK CRM — da attaccare alle landing e ai siti dei clienti.
//
// Obiettivo di questo pezzo: fornire una funzione `inviaForm(dati)` che POSTa
// a `/v1/submit` dell'API CRM usando una chiave pubblica sola scrittura.
// Deve girare nel browser (fetch nativo), su Cloudflare Workers, in Node >= 20.
// Nessuna dipendenza di runtime per restare leggero quando viene incluso nelle
// landing (bundle target < 5 KB gzipped).
//
// Nella prima fase (convivenza con Apps Script) l'SDK NON gestisce la risposta
// all'utente: la landing continua a mostrare la risposta del vecchio endpoint.
// L'SDK invia in modo "fire-and-forget" al nuovo CRM. Se fallisce, l'utente
// non se ne accorge: ci limitiamo a loggare in console per il controllo
// di coincidenza dati (vedi docs/convivenza-landing.md).

export const versionePacchetto = "0.0.0";
