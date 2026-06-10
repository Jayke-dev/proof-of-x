/* proof-of-x — client-side verifier for a static site. Zero dependencies
   (WebCrypto + fetch). Drop it on any page; it powers two things:

     1. an inline "Verify on this page" button  (data-verify-here / data-verify-result)
     2. a standalone /verify/ page              (#verify-app)

   It implements the SPEC §3–§4 algorithm inline — byte-identical to
   @kirkelabs/proof-of-x, inlined because a static site has no build step.

   TRUST MODEL (SPEC §9.1): the signer is judged against the wallet list published
   at proof-identity.json — NOT the address embedded in the page. A proof whose
   on-chain signer is not on that list is flagged "unrecognised" (a possible copy),
   even if the content and hash are internally consistent. Edit CONFIG for your
   namespace / network / identity file. */
(function () {
  "use strict";

  var CONFIG = {
    namespace: "acme",                                   // your namespace (SPEC §3.3); a page's island may override
    indexer: "https://mainnet-idx.algonode.cloud",       // Algorand indexer; use testnet-idx.algonode.cloud while testing
    identityUrl: "./proof-identity.json",                // published signer allowlist (SPEC §9.1)
    explorer: function (tx) { return "https://explorer.perawallet.app/tx/" + tx + "/"; },
  };

  var _id = undefined; // cached identity manifest {owner, anchorAddresses}
  async function getIdentity() {
    if (_id !== undefined) return _id;
    try {
      var r = await fetch(CONFIG.identityUrl, { cache: "no-store" });
      _id = r.ok ? await r.json() : null;
    } catch (e) { _id = null; }
    return _id;
  }
  function ownerLabel(id) { return (id && id.owner) ? id.owner : "the publisher"; }
  function allowlist(id) { return (id && Array.isArray(id.anchorAddresses)) ? id.anchorAddresses : null; }

  function toHex(buf) {
    var b = new Uint8Array(buf), s = "";
    for (var i = 0; i < b.length; i++) s += b[i].toString(16).padStart(2, "0");
    return s;
  }
  async function hashContent(content, url, resourceId, media) {
    var enc = new TextEncoder(), sep = new Uint8Array([0x7c]);
    var parts = [enc.encode((content || "").normalize("NFC")), sep,
                 enc.encode((url || "").normalize("NFC")), sep,
                 enc.encode((resourceId || "").normalize("NFC"))];
    if (media !== undefined && media !== null) { parts.push(sep, enc.encode(String(media).normalize("NFC"))); }
    var total = parts.reduce(function (n, p) { return n + p.length; }, 0);
    var all = new Uint8Array(total), off = 0;
    parts.forEach(function (p) { all.set(p, off); off += p.length; });
    return toHex(await crypto.subtle.digest("SHA-256", all));
  }
  function b64ToStr(b64) {
    var bin = atob(b64), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  }

  // → {state:'ok', recomputed, sender, round, txId, pinned, recognised}
  //  | {state:'pending'} | {state:'error', reason, recomputed} | {state:'fail', reason, recomputed}
  async function verifyProof(proof) {
    if (!proof || proof.status !== "anchored" || !proof.txId) return { state: "pending" };
    var ns = proof.namespace || CONFIG.namespace;
    var recomputed = await hashContent(proof.content, proof.canonicalUrl, proof.resourceId, proof.mediaCommitment);
    var res;
    try { res = await fetch(CONFIG.indexer + "/v2/transactions/" + proof.txId); }
    catch (e) { return { state: "error", reason: "indexer-unreachable", recomputed: recomputed }; }
    if (res.status === 404) return { state: "fail", reason: "tx-not-found", recomputed: recomputed };
    if (!res.ok) return { state: "error", reason: "indexer-error", recomputed: recomputed };
    var txn = (await res.json()).transaction;
    if (!txn || !txn.sender) return { state: "fail", reason: "tx-not-found", recomputed: recomputed };
    var pay = txn["payment-transaction"];
    if (!pay || pay.receiver !== txn.sender) return { state: "fail", reason: "not-self-payment", recomputed: recomputed };
    if ((pay.amount || 0) !== 0) return { state: "fail", reason: "not-zero-payment", recomputed: recomputed };
    var note;
    try { note = b64ToStr(txn.note || ""); } catch (e) { return { state: "fail", reason: "malformed-note", recomputed: recomputed }; }
    if (note !== ns + "-proof:sha256:" + recomputed) return { state: "fail", reason: "note-mismatch", recomputed: recomputed };

    // Content ↔ note ↔ on-chain signer are consistent. Now judge the signer's identity.
    var id = await getIdentity(), allow = allowlist(id);
    var pinned = Array.isArray(allow) && allow.length > 0;
    var recognised = pinned ? allow.indexOf(txn.sender) !== -1 : null;
    return { state: "ok", recomputed: recomputed, sender: txn.sender, round: txn["confirmed-round"] || 0, txId: proof.txId, pinned: pinned, recognised: recognised };
  }

  function shortAddr(a) { return a ? a.slice(0, 6) + "…" + a.slice(-6) : ""; }
  function readIsland(doc) {
    var el = doc.getElementById("proof-of-x");
    if (!el) return null;
    try { return JSON.parse(el.textContent); } catch (e) { return null; }
  }

  /* ---- inline "Verify on this page" button ---- */
  async function wireInlineButton() {
    var btn = document.querySelector("[data-verify-here]");
    var out = document.querySelector("[data-verify-result]");
    if (!btn || !out) return;
    var proof = readIsland(document);
    var owner = ownerLabel(await getIdentity());
    btn.addEventListener("click", async function () {
      btn.disabled = true; out.hidden = false; out.textContent = "Checking Algorand…";
      var r = await verifyProof(proof);
      btn.disabled = false;
      if (r.state === "ok" && r.recognised !== false) {
        out.textContent = "✓ Authentic. This text matches the note signed on Algorand"
          + (r.recognised ? " by " + owner + "’s verified wallet" : " by " + shortAddr(r.sender))
          + " in round " + r.round + (r.pinned ? "." : " (identity pin not configured).");
      } else if (r.state === "ok" && r.recognised === false) {
        out.textContent = "⚠ Anchored on-chain, but signed by a wallet NOT on " + owner + "’s published list ("
          + shortAddr(r.sender) + "). Treat as unverified — possible copy.";
      } else if (r.state === "pending") {
        out.textContent = "This page is not anchored yet.";
      } else if (r.state === "error") {
        out.textContent = "Couldn’t reach the chain (" + r.reason + "). Try again.";
      } else {
        out.textContent = "✗ Could not confirm (" + r.reason + "). The text may have changed since signing.";
      }
    });
  }

  /* ---- standalone /verify/ page ---- */
  function field(label, value, mono) {
    return '<div class="vrow"><dt>' + label + "</dt><dd" + (mono ? ' class="mono"' : "") + ">" + value + "</dd></div>";
  }
  async function runVerifyPage() {
    var mount = document.getElementById("verify-app");
    if (!mount) return;
    var params = new URLSearchParams(location.search);
    var u = params.get("u");
    var id = await getIdentity(), owner = ownerLabel(id), allow = allowlist(id);
    var idLine = (allow && allow.length)
      ? "Proofs here are signed by " + owner + ": " + allow.map(function (a) { return "<code>" + a + "</code>"; }).join(", ")
      : "Canonical signing wallet not published yet — identity pinning is pending.";

    mount.innerHTML =
      '<p class="verify-identity">' + idLine + "</p>" +
      '<form id="vform" class="verify-form"><label for="vurl">Page URL or path</label>' +
      '<div class="verify-inputrow"><input id="vurl" name="u" type="text" placeholder="./example-post.html" value="' +
      (u ? u.replace(/"/g, "&quot;") : "") + '"><button type="submit">Verify</button></div></form><div id="vout"></div>';
    var out = document.getElementById("vout");
    document.getElementById("vform").addEventListener("submit", function (e) { e.preventDefault(); go(document.getElementById("vurl").value.trim()); });

    async function go(path) {
      if (!path) { out.innerHTML = ""; return; }
      out.innerHTML = '<p class="verify-status">Fetching the page and checking Algorand…</p>';
      var doc;
      try {
        var html = await (await fetch(path)).text();
        doc = new DOMParser().parseFromString(html, "text/html");
      } catch (e) { out.innerHTML = '<p class="verify-status is-fail">Could not load that page.</p>'; return; }
      var proof = readIsland(doc);
      if (!proof) { out.innerHTML = '<p class="verify-status is-fail">No proof-of-x record found on that page.</p>'; return; }
      var r = await verifyProof(proof);
      var head;
      if (r.state === "ok" && r.recognised === true) head = '<p class="verify-status is-ok">✓ Authentic &amp; unaltered — signed by ' + owner + '’s verified wallet</p>';
      else if (r.state === "ok" && r.recognised === null) head = '<p class="verify-status is-ok">✓ Content matches the on-chain note <span class="dim">(identity pin pending)</span></p>';
      else if (r.state === "ok" && r.recognised === false) head = '<p class="verify-status is-fail">⚠ Unrecognised signer — not on ' + owner + '’s list (possible copy)</p>';
      else if (r.state === "pending") head = '<p class="verify-status">Not anchored yet</p>';
      else if (r.state === "error") head = '<p class="verify-status">Chain unreachable (' + r.reason + ")</p>";
      else head = '<p class="verify-status is-fail">✗ Not confirmed — ' + r.reason + "</p>";
      var rows = "<dl class='verify-detail'>" +
        field("Title", (proof.title || "").replace(/</g, "&lt;")) +
        field("Canonical URL", proof.canonicalUrl || "(empty)", true) +
        field("Recomputed SHA-256", r.recomputed || "—", true) +
        (r.state === "ok"
          ? field("Signed round", r.round) +
            field("On-chain signer", r.sender + (r.recognised === true ? " ✓" : r.recognised === false ? " ⚠ not on list" : ""), true) +
            field("Transaction", '<a href="' + CONFIG.explorer(r.txId) + '" target="_blank" rel="noopener">view on-chain ↗</a>')
          : (proof.txId ? field("Transaction", '<a href="' + CONFIG.explorer(proof.txId) + '" target="_blank" rel="noopener">view on-chain ↗</a>') : "")) +
        "</dl>";
      out.innerHTML = head + rows;
    }
    if (u) go(u);
  }

  if (document.readyState !== "loading") { wireInlineButton(); runVerifyPage(); }
  else document.addEventListener("DOMContentLoaded", function () { wireInlineButton(); runVerifyPage(); });
})();
