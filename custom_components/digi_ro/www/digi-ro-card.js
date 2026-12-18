/**
 * DIGI România card — design glass / modern.
 */
class DigiRoCard extends HTMLElement {
  setConfig(config) {
    this._config = {
      title: "DIGI România",
      sensors: {
        total: "sensor.digi_total_ultima_factura",
        rest: "sensor.digi_rest_de_plata",
        status: "sensor.digi_status_ultima_factura",
        date: "sensor.digi_data_ultimei_facturi",
        due: "sensor.digi_scadenta_ultima_factura",
        paid: "sensor.digi_factura_achitata",
        account: "sensor.digi_nume_cont",
        address: "sensor.digi_adresa_curenta",
        recent: "sensor.digi_facturi_recente",
        health: "sensor.digi_health",
      },
      ...config,
    };

    if (!this.shadowRoot) this.attachShadow({ mode: "open" });
  }

  set hass(hass) {
    this._hass = hass;
    this._render();
  }

  getCardSize() {
    return 6;
  }

  _state(entityId) {
    return this._hass?.states?.[entityId]?.state ?? "unknown";
  }

  _attrs(entityId) {
    return this._hass?.states?.[entityId]?.attributes ?? {};
  }

  _toNumber(value) {
    const n = Number(String(value ?? "").replace(",", "."));
    return Number.isFinite(n) ? n : null;
  }

  _money(value) {
    const n = this._toNumber(value);
    if (n === null) return this._esc(value ?? "-");
    return new Intl.NumberFormat("ro-RO", { style: "currency", currency: "RON" }).format(n);
  }

  _shortDate(value) {
    if (!value || ["-", "unknown", "unavailable"].includes(String(value))) return "-";
    const d = new Date(`${value}T00:00:00`);
    if (Number.isNaN(d.getTime())) return this._esc(value);
    return d.toLocaleDateString("ro-RO", { day: "numeric", month: "short" });
  }

  _esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    }[ch]));
  }

  _statusClass() {
    const rest = this._toNumber(this._state(this._config.sensors.rest)) ?? 0;
    const health = String(this._state(this._config.sensors.health)).toLowerCase();
    if (health.includes("reauth")) return "danger";
    if (rest > 0) return "warn";
    return "ok";
  }

  _openMoreInfo(entityId) {
    this.dispatchEvent(
      new CustomEvent("hass-more-info", {
        bubbles: true,
        composed: true,
        detail: { entityId },
      })
    );
  }

  _buildBars(recentAttrs) {
    const values = [];
    for (let i = 1; i <= 5; i++) {
      const amount = this._toNumber(recentAttrs[`Factura ${i} - valoare (lei)`]);
      const date = recentAttrs[`Factura ${i} - data emitere`] || `F${i}`;
      if (amount !== null) values.push({ amount, date });
    }
    if (!values.length) return "";

    const max = Math.max(...values.map((x) => x.amount), 1);
    return `
      <div class="bars">
        ${values
          .map(
            (x) => `
              <div class="bar-col">
                <div class="bar" style="height:${Math.max(8, Math.round((x.amount / max) * 72))}px"></div>
                <div class="bar-v">${Math.round(x.amount)}</div>
                <div class="bar-d">${this._esc(x.date)}</div>
              </div>`
          )
          .join("")}
      </div>`;
  }

  _render() {
    if (!this._hass || !this._config) return;

    const s = this._config.sensors;
    const statusClass = this._statusClass();
    const health = this._state(s.health);
    const recentAttrs = this._attrs(s.recent);
    const bars = this._buildBars(recentAttrs);

    const recentList = [];
    for (let i = 1; i <= 5; i++) {
      const issue = recentAttrs[`Factura ${i} - data emitere`];
      const amount = recentAttrs[`Factura ${i} - valoare (lei)`];
      if (!issue && !amount) continue;
      recentList.push(`<li><span>${this._esc(issue ?? "-")}</span><strong>${this._esc(amount ?? "-")} lei</strong></li>`);
    }

    const badgeText = statusClass === "danger" ? "Reauth" : statusClass === "warn" ? "Restanțe" : "La zi";

    this.shadowRoot.innerHTML = `
      <ha-card>
        <div class="glass ${statusClass}">
          <div class="glow"></div>

          <div class="head">
            <div class="brand">
              <div class="logo">D</div>
              <div class="head-text">
                <div class="title">${this._esc(this._config.title)}</div>
                <div class="meta">${this._esc(this._state(s.account))} · ${this._esc(this._state(s.address))}</div>
              </div>
            </div>
            <div class="pill ${statusClass}"><i class="pdot"></i>${badgeText}</div>
          </div>

          <div class="hero">
            <div class="hero-main">
              <span class="label">De plată</span>
              <strong class="big">${this._money(this._state(s.rest))}</strong>
              <span class="hint">Ultima factură ${this._money(this._state(s.total))}</span>
            </div>
            <div class="mini-grid">
              <div class="mini"><span class="label">Status</span><strong>${this._esc(this._state(s.status))}</strong></div>
              <div class="mini"><span class="label">Scadență</span><strong>${this._shortDate(this._state(s.due))}</strong></div>
              <div class="mini"><span class="label">Data facturii</span><strong>${this._shortDate(this._state(s.date))}</strong></div>
            </div>
          </div>

          ${bars ? `<div class="section-head"><span>Evoluție facturi</span></div>${bars}` : ""}

          <div class="section-head">
            <span>Facturi recente</span>
            <span class="count">${this._esc(this._state(s.recent))}</span>
          </div>
          <ul class="recent">${recentList.join("") || "<li><span>Nu există date</span></li>"}</ul>

          <div class="foot">
            <button id="reauthBtn">Reautentificare</button>
          </div>
        </div>
      </ha-card>
      <style>
        :host { display: block; }
        ha-card { background: transparent !important; box-shadow: none !important; border: none !important; }

        .glass {
          position: relative;
          overflow: hidden;
          padding: 16px;
          border-radius: 22px;
          color: var(--primary-text-color);
          background: rgba(18, 28, 46, 0.55);
          background:
            radial-gradient(120% 140% at 100% 0%, rgba(59, 130, 246, 0.28), transparent 48%),
            radial-gradient(100% 120% at 0% 100%, rgba(96, 165, 250, 0.15), transparent 55%),
            color-mix(in srgb, var(--ha-card-background, var(--card-background-color, #1b1b1f)) 58%, transparent);
          -webkit-backdrop-filter: blur(18px) saturate(140%);
          backdrop-filter: blur(18px) saturate(140%);
          border: 1px solid color-mix(in srgb, var(--primary-text-color) 16%, rgba(255, 255, 255, 0.35));
          box-shadow:
            0 18px 42px rgba(0, 0, 0, 0.28),
            inset 0 1px 0 rgba(255, 255, 255, 0.28);
        }
        .glow {
          position: absolute;
          inset: -45%;
          pointer-events: none;
          background:
            radial-gradient(circle at 78% 16%, rgba(59, 130, 246, 0.30), transparent 40%),
            radial-gradient(circle at 14% 88%, rgba(147, 197, 253, 0.16), transparent 44%);
          filter: blur(14px);
        }
        .glass > :not(.glow) { position: relative; z-index: 1; }

        .head { display: flex; justify-content: space-between; gap: 10px; align-items: center; }
        .brand { display: flex; align-items: center; gap: 10px; min-width: 0; }
        .logo {
          flex: 0 0 auto;
          width: 44px;
          height: 44px;
          border-radius: 14px;
          display: grid;
          place-items: center;
          font-size: 19px;
          font-weight: 800;
          color: #fff;
          background: linear-gradient(145deg, #60a5fa, #2563eb);
          box-shadow: 0 6px 16px rgba(37, 99, 235, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.42);
        }
        .head-text { min-width: 0; }
        .title { font-size: 17px; font-weight: 750; letter-spacing: 0.2px; line-height: 1.2; }
        .meta { font-size: 12px; color: var(--secondary-text-color); margin-top: 2px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

        .pill {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 5px 10px;
          border-radius: 999px;
          font-size: 12px;
          font-weight: 650;
          white-space: nowrap;
          border: 1px solid transparent;
        }
        .pill.ok { color: #43a047; background: rgba(67, 160, 71, 0.15); border-color: rgba(67, 160, 71, 0.35); }
        .pill.warn { color: #fb8c00; background: rgba(251, 140, 0, 0.16); border-color: rgba(251, 140, 0, 0.4); }
        .pill.danger { color: #ef4444; background: rgba(239, 68, 68, 0.16); border-color: rgba(239, 68, 68, 0.4); }
        .pdot { width: 7px; height: 7px; border-radius: 50%; background: currentColor; box-shadow: 0 0 8px currentColor; }

        .label { display: block; font-size: 10px; font-weight: 650; letter-spacing: 0.6px; text-transform: uppercase; color: var(--secondary-text-color); }

        .hero { display: grid; grid-template-columns: 1.05fr 1fr; gap: 10px; margin-top: 14px; }
        .hero-main {
          padding: 13px;
          border-radius: 16px;
          border: 1px solid color-mix(in srgb, var(--primary-text-color) 12%, rgba(255, 255, 255, 0.28));
          background: linear-gradient(140deg, rgba(59, 130, 246, 0.34), rgba(59, 130, 246, 0.07));
          box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.2);
        }
        .big { display: block; font-size: 28px; font-weight: 800; letter-spacing: -0.3px; margin-top: 3px; font-variant-numeric: tabular-nums; }
        .hint { display: block; font-size: 11px; color: var(--secondary-text-color); margin-top: 3px; }

        .mini-grid { display: grid; grid-template-columns: 1fr; gap: 8px; }
        .mini {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 8px;
          padding: 8px 10px;
          border-radius: 12px;
          background: color-mix(in srgb, var(--card-background-color, #1b1b1f) 38%, transparent);
          border: 1px solid color-mix(in srgb, var(--primary-text-color) 10%, rgba(255, 255, 255, 0.2));
        }
        .mini .label { font-size: 9px; }
        .mini strong { font-size: 13px; font-variant-numeric: tabular-nums; text-align: right; }

        .section-head { display: flex; justify-content: space-between; align-items: center; margin-top: 14px; font-size: 12px; font-weight: 700; letter-spacing: 0.3px; }
        .section-head .count { font-size: 11px; font-weight: 650; color: var(--secondary-text-color); background: rgba(255, 255, 255, 0.12); border-radius: 999px; padding: 1px 8px; }

        .bars {
          margin-top: 8px;
          display: flex;
          align-items: flex-end;
          gap: 7px;
          min-height: 92px;
          padding: 8px 8px 4px;
          border-radius: 14px;
          background: color-mix(in srgb, var(--card-background-color, #1b1b1f) 32%, transparent);
          border: 1px solid color-mix(in srgb, var(--primary-text-color) 10%, rgba(255, 255, 255, 0.18));
        }
        .bar-col { flex: 1; text-align: center; min-width: 0; }
        .bar { width: 100%; border-radius: 8px 8px 2px 2px; background: linear-gradient(180deg, #60a5fa, #2563eb); box-shadow: 0 4px 12px rgba(37, 99, 235, 0.35); }
        .bar-v { font-size: 10px; margin-top: 4px; font-variant-numeric: tabular-nums; }
        .bar-d { font-size: 9px; color: var(--secondary-text-color); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

        ul.recent { margin: 7px 0 0; padding: 0; list-style: none; display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
        ul.recent li { display: flex; justify-content: space-between; gap: 6px; font-size: 11px; padding: 6px 8px; border-radius: 10px; background: color-mix(in srgb, var(--card-background-color, #1b1b1f) 34%, transparent); border: 1px solid color-mix(in srgb, var(--primary-text-color) 9%, rgba(255, 255, 255, 0.16)); }
        ul.recent li span { color: var(--secondary-text-color); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

        .foot { display: flex; justify-content: flex-end; margin-top: 10px; }
        button {
          border: 1px solid color-mix(in srgb, var(--primary-text-color) 15%, rgba(255, 255, 255, 0.22));
          border-radius: 999px;
          padding: 6px 12px;
          cursor: pointer;
          background: rgba(59, 130, 246, 0.18);
          color: var(--primary-text-color);
          font-size: 12px;
          font-weight: 600;
        }
        button:hover { background: rgba(59, 130, 246, 0.30); }

        @media (max-width: 420px) {
          .hero { grid-template-columns: 1fr; }
          ul.recent { grid-template-columns: 1fr; }
        }
        @media (prefers-reduced-motion: reduce) {
          button { transition: none; }
        }
      </style>
    `;

    this.shadowRoot.getElementById("reauthBtn")?.addEventListener("click", () => {
      this._openMoreInfo(this._config.sensors.health);
    });
  }
}

customElements.define("digi-ro-card", DigiRoCard);
window.customCards = window.customCards || [];
window.customCards.push({
  type: "digi-ro-card",
  name: "DIGI România Card",
  description: "Card DIGI cu design glass — status, grafic facturi și Reauth",
});
