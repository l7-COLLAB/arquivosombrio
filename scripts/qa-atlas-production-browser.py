#!/usr/bin/env python3
"""Homologação visual read-only do Atlas publicado (Chromium mobile e desktop).

Captura screenshots e JSON mesmo em caso de falha; sem autenticação, sem escrita.
"""
import argparse
import datetime
import json
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright, expect


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--origin", default="https://arquivosombrio.net.br")
    parser.add_argument("--require-globe", action="store_true", help="Exigir a nova versão do globo após publicação")
    parser.add_argument("--output", default="artifacts/atlas-production-browser")
    args = parser.parse_args()
    folder = Path(args.output)
    folder.mkdir(parents=True, exist_ok=True)
    root = args.origin.rstrip("/")
    report = {"site": root, "timestamp": datetime.datetime.now(datetime.timezone.utc).isoformat(),
              "result": "failed", "checks": [], "errors": []}

    def check(label, predicate, detail):
        entry = {"name": label, "passed": bool(predicate), "detail": detail}
        report["checks"].append(entry)
        if not predicate:
            raise AssertionError(f"{label}: {detail}")

    try:
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(headless=True, args=["--no-sandbox"])
            for width, height, label in [(390, 844, "mobile"), (1440, 900, "desktop")]:
                context = browser.new_context(
                    viewport={"width": width, "height": height},
                    is_mobile=width < 600,
                    has_touch=width < 600,
                    reduced_motion="reduce",
                )
                page = context.new_page()
                errors = []
                api_responses = []
                page.on("pageerror", lambda error: errors.append(str(error)))
                page.on("response", lambda response: api_responses.append(response)
                        if "/rest/v1/case_atlas_public?" in response.url and response.request.method == "GET" else None)
                try:
                    home = page.goto(root + "/", wait_until="domcontentloaded", timeout=45000)
                    check(label + "_home_http", home is not None and home.status == 200, "Home pública")
                    if page.locator("#menu-toggle").is_visible():
                        page.locator("#menu-toggle").click()
                        nav = page.locator('#sidebar-menu a[href="atlas.html"]')
                    else:
                        page.locator(".home-nav-more summary").click()
                        nav = page.locator('.home-nav-more a[href="atlas.html"]')
                    expect(nav).to_be_visible(timeout=10000)
                    check(label + "_public_menu", True, "Atlas disponível no menu sem autenticação")
                    with page.expect_navigation(wait_until="domcontentloaded", timeout=45000) as navigation:
                        nav.click()
                    response = navigation.value
                    errors.clear()
                    check(label + "_http", response is not None and response.status == 200,
                          f"status={response.status if response else '?'}")
                    expect(page.locator("#atlas-map")).to_be_visible(timeout=15000)
                    page.wait_for_function("""() => {
                       const node=document.getElementById('atlas-count');
                       return node && /\\d+ casos?/.test(node.textContent)
                    }""", timeout=45000)
                    check(label + "_anonymous_route", page.url.split("?")[0].endswith("/atlas.html"),
                          "Sem redirecionamento para login")
                    total = int(page.locator("#atlas-total").inner_text())
                    data = [item for response in api_responses for item in response.json()]
                    public_count = len({(item["source_type"], item["source_id"]) for item in data})
                    check(label + "_api_count", total == public_count and public_count > 0,
                          f"{public_count} casos recebidos pela API anônima e exibidos")
                    check(label + "_count", page.locator("#atlas-count").inner_text() == f"{total} casos",
                          f"{total} casos únicos na seleção inicial")
                    check(label + "_stats", total == int(page.locator("#atlas-dossiers").inner_text()) + int(page.locator("#atlas-daily").inner_text()),
                          "Contagem de editorias confere com total")
                    case_count = page.locator(".case").count()
                    check(label + "_list", case_count >= 1,
                          f"{case_count} casos renderizados")
                    globe_ready = page.locator("#atlas-map.globe-ready canvas").count() == 1
                    if args.require_globe or "/js/atlas-globe.js?v=" in page.content():
                        check(label + "_globe", globe_ready, "Globo nativo inicializado")
                        check(label + "_total", int(page.locator("#atlas-total").inner_text()) >= 60,
                              "Ao menos 60 casos reais disponíveis")
                        check(label + "_markers", page.locator(".globe-marker").count() >= 1,
                              "Marcadores interativos prontos")
                    else:
                        check(label + "_leaflet", page.locator("#atlas-map.leaflet-container").count() == 1,
                              "Mapa anterior disponível para diagnóstico pré-publicação")
                    metrics = page.evaluate("""() => ({
                        width: window.innerWidth,
                        scrollWidth: document.documentElement.scrollWidth,
                        bodyWidth: document.body.scrollWidth
                    })""")
                    check(label + "_no_overflow",
                          metrics["scrollWidth"] <= width + 2 and metrics["bodyWidth"] <= width + 2,
                          json.dumps(metrics))
                    check(label + "_case_links", all(
                        (link.get_attribute("href") or "").startswith("/arquivo/")
                        for link in page.locator(".case-body a").all()
                    ), "Links para registros internos devem apontar para /arquivo/")
                    page.screenshot(path=str(folder / (label + ".png")),
                                    full_page=True, animations="disabled")
                    page.locator("#atlas-search").fill("Bogotá")
                    expect(page.locator("#atlas-count")).to_have_text("1 caso", timeout=15000)
                    check(label + "_search", page.locator(".case").count() == 1,
                          "Pesquisa Bogotá retorna um caso")
                    page.locator("#atlas-clear").click()
                    page.locator("#atlas-country").select_option("Brasil")
                    page.wait_for_timeout(250)
                    check(label + "_country_filter",
                          page.locator(".case").count() >= 1,
                          "Seleção Brasil filtra sem erro")
                    page.locator("#atlas-clear").click()
                    if not page.locator("#atlas-type").is_visible():
                        page.locator(".advanced summary").click()
                    page.locator("#atlas-type").select_option("dossie")
                    expect(page.locator("#atlas-count")).to_have_text(page.locator("#atlas-dossiers").inner_text() + " casos")
                    check(label + "_category_filter", all(t == "Dossiê" for t in page.locator(".case-kind").all_text_contents()),
                          "Filtro por editoria")
                    page.locator("#atlas-clear").click()
                    if '/js/atlas-criminal.js?v=6' in page.content():
                        if not page.locator("#atlas-city").is_visible():
                            page.locator(".advanced summary").click()
                        cities = set(page.locator("#atlas-city option").all_text_contents()[1:])
                        expected_cities = {row["city"] for row in data
                                           if row["location_precision"] in ("city", "metro") and row["city"]}
                        check(label + "_precision", cities == expected_cities, "Somente localidades com precisão de cidade/metropolitana")
                    check(label + "_js_errors", len(errors) == 0, "; ".join(errors[:5]))
                finally:
                    if (folder / (label + ".png")).exists() is False:
                        try:
                            page.screenshot(path=str(folder / (label + "-failure.png")),
                                            full_page=True, timeout=5000)
                        except Exception:
                            pass
                    context.close()
            browser.close()
        report["result"] = "passed"
    except Exception as exc:
        report["errors"].append(str(exc))
    finally:
        result = json.dumps(report, indent=2, ensure_ascii=False)
        (folder / "report.json").write_text(result + "\n", encoding="utf-8")
        print(result)
    return 0 if report["result"] == "passed" else 1


if __name__ == "__main__":
    sys.exit(main())
