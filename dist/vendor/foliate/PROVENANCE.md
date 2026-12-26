Foliate.js, MIT, https://github.com/johnfactotum/foliate-js
Pinned source commit: 78914aef4466eb960965702401634c2cb348e9b1
Vendored EPUB parser, EPUB CFI, paginator and fixed-layout renderer.
Local patch: remove allow-scripts from both iframe sandbox attributes.
Moye uses a bounded ZIP loader, removes active content, injects CSP and handles links.

Local gesture patch (2026-10-23): paginator touch handlers return when manual-touch is set, allowing the Moye host to recognize gestures once without duplicate page turns. Other embedders retain upstream touch behavior.

Moye 2.0: load sanitized blob documents via srcdoc in both sandboxed frames. Guard late font and background callbacks after the view closes.
