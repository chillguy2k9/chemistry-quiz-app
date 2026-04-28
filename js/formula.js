/**
 * formula.js — Chemical formula renderer
 * Converts plain-text chemistry notation to styled HTML.
 *
 * Supported patterns:
 *   CH3OH  → CH₃OH      (subscript digits after element symbols)
 *   ->     → →          (reaction arrow)
 *   <=>    → ⇌          (equilibrium arrow)
 *   70 do C → 70°C
 *   (2-)   → superscript charge
 *   n>=1   → n ≥ 1
 */

(function () {
    'use strict';

    // Simple text-level substitutions (order matters)
    const TEXT_SUBS = [
        [/<=>|⇌/g,                      ' ⇌ '],
        [/\s*->\s*/g,                    ' → '],
        [/(\d+)\s*do\s*C\b/gi,          (_, n) => `${n}°C`],
        [/n\s*>=\s*(\d)/g,              'n ≥ $1'],
        [/n\s*<=\s*(\d)/g,              'n ≤ $1'],
        [/>=\s*(\d)/g,                  '≥ $1'],
        [/<=\s*(\d)/g,                  '≤ $1'],
    ];

    /**
     * Render a chemistry-containing string to HTML.
     * Safe to call on any text; non-chemical text passes through unchanged.
     * @param {string} text
     * @returns {string} HTML string
     */
    function renderChem(text) {
        let s = String(text);

        // 1. Plain-text substitutions
        for (const [pattern, repl] of TEXT_SUBS) {
            s = s.replace(pattern, repl);
        }

        // 2. Subscript: digits that immediately follow one or two element letters
        //    Pattern: uppercase letter + optional lowercase + digits
        //    e.g.  H2, C3, SO4, CH3, Cu2
        s = s.replace(/([A-Z][a-z]?)(\d+)/g, '$1<sub>$2</sub>');

        // 3. Superscript ionic charges written as (2+), (3-), (+), (-) etc.
        s = s.replace(/\((\d*[+\-]+)\)/g, '<sup>$1</sup>');

        // 4. Superscript trailing charges on ions: Cr3+, Fe2+, Na+
        //    Only at word boundary or before space / end
        s = s.replace(/([A-Z][a-z]?(?:<sub>\d+<\/sub>)?)(\d*[+\-])(?=\s|$|[,.])/g,
                      '$1<sup>$2</sup>');

        // 5. Wrap recognised formulas in a styled span for extra visual polish
        //    A "formula token" is any word containing <sub> or <sup>
        s = s.replace(/(\S*(?:<sub>|<sup>)\S*)/g,
                      '<span class="chem-formula">$1</span>');

        return s;
    }

    // Expose globally (no bundler / module system needed)
    window.renderChem = renderChem;
})();
