"use strict";
// Public metadata from the same build as the visible HTML. No private data or article bodies.
(() => {
    let catalog = {};
    try {
        catalog = JSON.parse(document.getElementById("as-public-listings")?.textContent || "{}");
    } catch (error) {
        console.warn("Índice inicial indisponível.", error);
    }
    const previews = new Map();
    for (const rows of Object.values(catalog)) {
        for (const item of rows) {
            if (item.__thumb) previews.set(item.imagem || item.imagem_capa, item.__thumb);
        }
    }
    const cardTitles = new Map();
    for (const [table, rows] of Object.entries(catalog)) {
        for (const item of rows) {
            if (item.__card_title) cardTitles.set(`${table}:${item.id}`, item);
        }
    }
    window.ArquivoListagens = {
        cardTitle: (table, row) => {
            if (row.titulo_vitrine) return row.titulo_vitrine;
            const entry = cardTitles.get(`${table}:${row.id}`);
            return entry && entry.titulo === row.titulo ? entry.__card_title : row.titulo;
        },
        preview: url => previews.get(url) || url,
        has: table => Array.isArray(catalog[table]),
        read: table => Array.isArray(catalog[table]) ? catalog[table].slice() : [],
        published: row => {
            if (row.status_publicacao && row.status_publicacao !== "publicado") return false;
            const value = row.published_at || row.publicado_em;
            return !value || (Number.isFinite(Date.parse(value)) && Date.parse(value) <= Date.now());
        }
    };
})();
