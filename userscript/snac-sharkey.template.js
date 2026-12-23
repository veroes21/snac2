// ==UserScript==
// @name         snac2 Sharkey UI (AiScript)
// @namespace    github.com/veroes21/snac2
// @version      1.0.0
// @description  Sharkey-like helpers for snac2, written in AiScript. Works with snac-misskey.user.css.
// @author       veroes21
// @match        https://snac.veroes.eu/*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

// This file is built by userscript/build-userscript.mjs.
// Do not edit snac-sharkey.user.js by hand.
// Edit snac-sharkey.aiscript for behaviour and
// userscript/snac-sharkey.template.js for the bridge.
//
// Structure of this userscript:
//   1. the AiScript interpreter, built from @syuilo/aiscript, inline
//   2. a small bridge that gives AiScript a safe set of DOM functions
//   3. the AiScript script (snac-sharkey.aiscript), inline
//   4. a boot function that parses and runs the script
//
// Nothing here sends data to other hosts. The only network request
// is the same-origin form POST that snac2 itself would do.

(function () {
  'use strict';

  var doc = document;

  function report(err) {
    var msg = err && err.message ? err.message : String(err);
    if (typeof console !== 'undefined' && console.warn) {
      console.warn('[snac-sharkey] ' + msg);
    }
  }

  // ============================================================
  // 1. Embedded AiScript interpreter
  //    Package: @syuilo/aiscript (see the version and license
  //    notice in the banner below). Built as a minified IIFE.
  // ============================================================
  /*@@INTERPRETER@@*/

  // ============================================================
  // 2. Bridge: the only DOM functions AiScript can call
  //    Namespace "Snac:". Every function is small and does one
  //    thing. Element handles are numbers; 0 means "no element".
  // ============================================================

  // Minimal styles for the elements the script adds. The Sharkey
  // look itself comes from snac-misskey.user.css. The colours use
  // the CSS variables of that style and fall back to plain values
  // when the style is not installed.
  function installStyles() {
    if (doc.getElementById('snac-ux-style')) return;
    var style = doc.createElement('style');
    style.id = 'snac-ux-style';
    style.textContent = [
      '.snac-ux-proxy{position:absolute!important;width:1px!important;height:1px!important;padding:0!important;margin:-1px!important;overflow:hidden!important;clip-path:inset(50%)!important;white-space:nowrap!important;border:0!important}',
      '.snac-ux-icon-btn{display:inline-flex!important;align-items:center!important;justify-content:center!important;box-sizing:border-box;width:2rem;height:2rem;min-width:2rem;padding:0!important;border-radius:999px!important;border:1px solid transparent!important;background:var(--card-2,#f5f6fc)!important;color:var(--muted,#6f758e)!important;font:inherit;font-size:.95rem!important;font-weight:400!important;line-height:1!important;cursor:pointer;vertical-align:middle}',
      '.snac-ux-icon-btn:hover,.snac-ux-icon-btn:focus-visible{background:var(--accent-soft,#f1edff)!important;color:var(--accent,#8b5cf6)!important;border-color:var(--accent-border,#ddd2ff)!important}',
      '.snac-ux-icon-btn.snac-ux-on{background:var(--accent-soft,#f1edff)!important;color:var(--accent,#8b5cf6)!important;border-color:var(--accent-border,#ddd2ff)!important}',
      '.snac-ux-icon-btn[disabled]{opacity:.55;cursor:wait}',
      '.snac-ux-theme{display:inline-flex!important;align-items:center!important;justify-content:center!important;width:2.1rem;height:2.1rem;margin-left:auto;padding:0!important;border-radius:999px!important;border:1px solid var(--line,#e4e7f2)!important;background:var(--card-2,#f5f6fc)!important;color:var(--muted,#6f758e)!important;font:inherit;font-size:1rem!important;line-height:1!important;cursor:pointer;flex:0 0 auto}',
      '.snac-ux-theme:hover,.snac-ux-theme:focus-visible{background:var(--accent-soft,#f1edff)!important;color:var(--accent,#8b5cf6)!important;border-color:var(--accent-border,#ddd2ff)!important}',
      '.snac-ux-counter{display:block;text-align:right;margin:.15rem .25rem 0;font-size:.72rem;line-height:1.2;color:var(--muted,#6f758e);font-variant-numeric:tabular-nums}',
      '.snac-top-nav > a.snac-ux-active{background:var(--accent-soft,#f1edff)!important;color:var(--accent,#8b5cf6)!important;font-weight:700}',
      '.snac-ux-icon-summary{font-size:.95rem!important;padding:.32rem .62rem!important;line-height:1!important}'
    ].join('\n');
    (doc.head || doc.documentElement).appendChild(style);
  }

  // Build the set of constants passed to the AiScript interpreter.
  // interpRef.current is filled in after the interpreter is made;
  // the callbacks below run later, when it is set.
  var interpRef = { current: null };

  function makeBridge() {
    var V = AiScript.values;
    var elToId = new Map();
    var idToEl = new Map();
    var nextId = 0;

    function add(el) {
      if (!el || el.nodeType !== 1) return 0;
      var id = elToId.get(el);
      if (!id) {
        id = ++nextId;
        elToId.set(el, id);
        idToEl.set(id, el);
      }
      return id;
    }

    function get(v) {
      if (!v || v.type !== 'num' || !v.value) return null;
      return idToEl.get(v.value) || null;
    }

    function num(v) {
      return v && v.type === 'num' ? v.value : 0;
    }

    function str(v) {
      return v && v.type === 'str' ? v.value : '';
    }

    function root(v) {
      return v && v.type === 'num' && v.value ? (idToEl.get(v.value) || null) : doc;
    }

    // Call an AiScript function from a DOM event. Errors go to the
    // console; the page keeps working.
    function invoke(fn, args) {
      if (!fn || fn.type !== 'fn' || !interpRef.current) return;
      try {
        Promise.resolve(interpRef.current.execFnSimple(fn, args || [])).catch(report);
      } catch (err) {
        report(err);
      }
    }

    function fieldValue(el) {
      var tag = el.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
        return String(el.value == null ? '' : el.value);
      }
      return String(el.textContent == null ? '' : el.textContent);
    }

    return {
      // First element that matches sel, inside root (0 = document).
      'Snac:query': V.FN_NATIVE(function (args) {
        var r = root(args[1]);
        if (!r) return V.NUM(0);
        try {
          return V.NUM(add(r.querySelector(str(args[0]))));
        } catch (err) {
          return V.NUM(0);
        }
      }),

      // All elements that match sel, inside root (0 = document).
      'Snac:queryAll': V.FN_NATIVE(function (args) {
        var r = root(args[1]);
        if (!r) return V.ARR([]);
        try {
          var list = r.querySelectorAll(str(args[0]));
          var out = [];
          for (var i = 0; i < list.length; i++) out.push(V.NUM(add(list[i])));
          return V.ARR(out);
        } catch (err) {
          return V.ARR([]);
        }
      }),

      // Click an element, as a user click would.
      'Snac:click': V.FN_NATIVE(function (args) {
        var el = get(args[0]);
        if (el && typeof el.click === 'function') el.click();
        return V.NULL;
      }),

      // Text of an element, or value of an input, textarea or select.
      'Snac:text': V.FN_NATIVE(function (args) {
        var el = get(args[0]);
        return V.STR(el ? fieldValue(el) : '');
      }),

      // Set text, or value of an input, textarea or select.
      'Snac:setText': V.FN_NATIVE(function (args) {
        var el = get(args[0]);
        if (el) {
          var tag = el.tagName;
          var value = str(args[1]);
          if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
            el.value = value;
          } else {
            el.textContent = value;
          }
        }
        return V.NULL;
      }),

      // Attribute value, "" when missing.
      'Snac:attr': V.FN_NATIVE(function (args) {
        var el = get(args[0]);
        if (!el) return V.STR('');
        var v = el.getAttribute(str(args[1]));
        return V.STR(v == null ? '' : String(v));
      }),

      // Set an attribute. An empty value removes the attribute.
      'Snac:setAttr': V.FN_NATIVE(function (args) {
        var el = get(args[0]);
        if (el) {
          var name = str(args[1]);
          var value = str(args[2]);
          if (name) {
            if (value === '') el.removeAttribute(name);
            else el.setAttribute(name, value);
          }
        }
        return V.NULL;
      }),

      // Add an event listener. fn gets one argument: the element
      // that fired the event (the target, not the listener element).
      'Snac:on': V.FN_NATIVE(function (args) {
        var el = get(args[0]);
        var name = str(args[1]);
        var fn = args[2];
        if (!el || !name || !fn) return V.NULL;
        el.addEventListener(name, function (event) {
          var target = event && event.target;
          if (target && target.nodeType !== 1) target = target.parentElement;
          invoke(fn, [V.NUM(add(target))]);
        });
        return V.NULL;
      }),

      // Make a new element. tag defaults to "div". text sets its
      // textContent. The element is detached until append/place/after.
      'Snac:create': V.FN_NATIVE(function (args) {
        var tag = str(args[0]) || 'div';
        var el;
        try {
          el = doc.createElement(tag);
        } catch (err) {
          return V.NUM(0);
        }
        var text = str(args[1]);
        if (text) el.textContent = text;
        return V.NUM(add(el));
      }),

      'Snac:append': V.FN_NATIVE(function (args) {
        var parent = get(args[0]);
        var child = get(args[1]);
        if (parent && child) parent.appendChild(child);
        return V.NULL;
      }),

      // Insert node in front of ref.
      'Snac:place': V.FN_NATIVE(function (args) {
        var ref = get(args[0]);
        var node = get(args[1]);
        if (ref && node && ref.parentNode) ref.parentNode.insertBefore(node, ref);
        return V.NULL;
      }),

      // Insert node right after ref.
      'Snac:after': V.FN_NATIVE(function (args) {
        var ref = get(args[0]);
        var node = get(args[1]);
        if (ref && node && ref.parentNode) ref.parentNode.insertBefore(node, ref.nextSibling);
        return V.NULL;
      }),

      // Previous element sibling, or 0.
      'Snac:prev': V.FN_NATIVE(function (args) {
        var el = get(args[0]);
        return V.NUM(add(el ? el.previousElementSibling : null));
      }),

      // Nearest parent (or the element itself) that matches sel, or 0.
      'Snac:closest': V.FN_NATIVE(function (args) {
        var el = get(args[0]);
        if (!el || typeof el.closest !== 'function') return V.NUM(0);
        try {
          return V.NUM(add(el.closest(str(args[1]))));
        } catch (err) {
          return V.NUM(0);
        }
      }),

      // Send a form in the background, as a normal snac2 POST.
      // The clicked submit button (input) is not part of FormData,
      // so its name/value (for example action=Like) is added by hand.
      // On any failure, fall back to clicking the real input, which
      // does the normal form submit. Returns true when the request
      // got a 2xx answer. (Async: AiScript waits for the result.)
      'Snac:submit': V.FN_NATIVE(async function (args) {
        var form = get(args[0]);
        var input = get(args[1]);
        if (!form) return V.BOOL(false);

        function fallback() {
          if (input && typeof input.click === 'function') input.click();
          else if (typeof form.submit === 'function') form.submit();
        }

        try {
          var data = new FormData(form);
          if (input && input.name) data.append(input.name, input.value);
          var res = await fetch(form.action, {
            method: 'POST',
            body: data,
            credentials: 'same-origin',
            redirect: 'follow'
          });
          if (!res || !res.ok) {
            fallback();
            return V.BOOL(false);
          }
          return V.BOOL(true);
        } catch (err) {
          fallback();
          return V.BOOL(false);
        }
      }),

      // Call fn() 100 ms after the page body changes. This lets the
      // script pick up posts that snac2 loads with "More..." links.
      'Snac:observe': V.FN_NATIVE(function (args) {
        var fn = args[0];
        if (typeof MutationObserver !== 'function' || !doc.body) return V.NULL;
        var timer = 0;
        var mo = new MutationObserver(function () {
          if (timer) return;
          timer = setTimeout(function () {
            timer = 0;
            invoke(fn, []);
          }, 100);
        });
        mo.observe(doc.body, { childList: true, subtree: true });
        return V.NULL;
      }),

      // Call fn() when the DOM is ready. The userscript runs at
      // document-idle, so this is usually on the next tick.
      'Snac:onReady': V.FN_NATIVE(function (args) {
        var fn = args[0];
        if (doc.readyState === 'loading') {
          doc.addEventListener('DOMContentLoaded', function () { invoke(fn, []); });
        } else {
          setTimeout(function () { invoke(fn, []); }, 0);
        }
        return V.NULL;
      }),

      // Local storage, wrapped so a blocked storage cannot break the page.
      'Snac:storageRead': V.FN_NATIVE(function (args) {
        try {
          var v = localStorage.getItem(str(args[0]));
          return V.STR(v == null ? '' : String(v));
        } catch (err) {
          return V.STR('');
        }
      }),

      'Snac:storageWrite': V.FN_NATIVE(function (args) {
        try {
          localStorage.setItem(str(args[0]), str(args[1]));
        } catch (err) {
          // Private mode or storage full: the theme still works for
          // this page view, it is just not remembered.
        }
        return V.NULL;
      }),

      // Current path, for example "/admin/notifications".
      'Snac:path': V.FN_NATIVE(function () {
        return V.STR(location.pathname);
      }),

      // Absolute URL for a path.
      'Snac:url': V.FN_NATIVE(function (args) {
        try {
          return V.STR(new URL(str(args[0]), location.href).href);
        } catch (err) {
          return V.STR('');
        }
      }),

      // Path part of a URL or of a link href.
      'Snac:pathOf': V.FN_NATIVE(function (args) {
        try {
          return V.STR(new URL(str(args[0]), location.href).pathname);
        } catch (err) {
          return V.STR('');
        }
      }),

      // Copy text to the clipboard. Uses the Clipboard API when the
      // browser allows it, and a hidden textarea as fallback.
      'Snac:copy': V.FN_NATIVE(async function (args) {
        var text = str(args[0]);
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(text);
            return V.BOOL(true);
          }
        } catch (err) {
          // Permission denied or not a secure context: try fallback.
        }
        try {
          var ta = doc.createElement('textarea');
          ta.value = text;
          ta.setAttribute('readonly', '');
          ta.style.position = 'fixed';
          ta.style.top = '-1000px';
          ta.style.opacity = '0';
          doc.body.appendChild(ta);
          ta.select();
          var ok = doc.execCommand('copy');
          doc.body.removeChild(ta);
          return V.BOOL(!!ok);
        } catch (err) {
          return V.BOOL(false);
        }
      })
    };
  }

  // ============================================================
  // 3. Embedded AiScript source (snac-sharkey.aiscript)
  // ============================================================
  var SNAC_AISCRIPT_SOURCE = /*@@AISCRIPT_JSON@@*/;

  // ============================================================
  // 4. Boot: parse the AiScript, make the interpreter, run it.
  //    Any error is logged and the page keeps working.
  // ============================================================
  try {
    if (!doc.body) return;

    installStyles();

    var consts = makeBridge();
    var interpreter = new AiScript.Interpreter(consts, {
      out: function (value) {
        if (typeof console !== 'undefined' && console.log) {
          console.log('[snac-sharkey]', value && value.value !== undefined ? value.value : value);
        }
      },
      err: report
    });
    interpRef.current = interpreter;

    var ast = AiScript.Parser.parse(SNAC_AISCRIPT_SOURCE);
    Promise.resolve(interpreter.exec(ast)).catch(report);
  } catch (err) {
    report(err);
  }
})();
