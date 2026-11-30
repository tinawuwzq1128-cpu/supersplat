// The Theory page of Splat Inspector: what the views show, planar meshing,
// and the design moves after Michael Young, with references.

const THEORY_HTML = `
  <h2 class="title">Theory: reading, meshing and playing with Gaussian splats</h2>
  <p class="lede">Background for the tools in this inspector: what each view shows, how the planar mesher turns splats into architecture-like planes, and a set of design moves drawn from Michael Young's writing on realism and scanned images.</p>
  <div class="jump"><a href="#" data-jump="m-views">Four views</a><a href="#" data-jump="m-mesh">Planar meshing</a><a href="#" data-jump="m-young">After Michael Young</a><a href="#" data-jump="m-refs">References</a></div>

  <section class="msec" id="m-views">
    <h3 class="mh">Four ways to read the same splats</h3>
    <p class="mp">A trained splat is millions of soft, coloured, flattened Gaussians. Each view in the inspector reads one property of every splat and draws it as colour.</p>
    <div class="dgwrap"><svg class="dg" viewBox="0 0 680 530" role="img"><title>How the four views are computed</title><desc>Colour: one splat seen from two cameras shows two colours. Depth: splats shaded by distance, near white and far dark. Normals: thinnest axis encoded as RGB. Detail heat map: small dense splats hot, large sparse splats cool.</desc>
<defs><marker id="m-ar" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M2 1L8 5L2 9" fill="none" stroke="context-stroke" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></marker></defs>
<g class="fr"><rect x="40" y="30" width="290" height="230" rx="8"/><rect x="350" y="30" width="290" height="230" rx="8"/><rect x="40" y="280" width="290" height="230" rx="8"/><rect x="350" y="280" width="290" height="230" rx="8"/></g>
<line x1="89" y1="73" x2="204" y2="112" stroke="#F0997B" stroke-width="2"/><line x1="89" y1="167" x2="204" y2="128" stroke="#993C1D" stroke-width="2"/>
<circle cx="80" cy="70" r="8" fill="#5F5E5A"/><circle cx="80" cy="170" r="8" fill="#5F5E5A"/>
<rect x="64" y="88" width="32" height="16" rx="3" fill="#F0997B"/><rect x="64" y="136" width="32" height="16" rx="3" fill="#712B13"/>
<ellipse cx="240" cy="120" rx="36" ry="13" fill="#D85A30" transform="rotate(-15 240 120)"/>
<text class="s" x="240" y="160" text-anchor="middle">one splat, two cameras</text>
<text class="h" x="185" y="222" text-anchor="middle">Colour</text><text class="s" x="185" y="242" text-anchor="middle">base colour + SH by viewing angle</text>
<circle cx="382" cy="110" r="8" fill="#5F5E5A"/>
<ellipse cx="445" cy="110" rx="14" ry="22" fill="#F1EFE8" stroke="#888780" stroke-width="0.5"/><ellipse cx="520" cy="110" rx="14" ry="22" fill="#888780"/><ellipse cx="595" cy="110" rx="14" ry="22" fill="#2C2C2A"/>
<line x1="392" y1="155" x2="620" y2="155" class="ax" marker-end="url(#m-ar)"/>
<text class="s" x="445" y="178" text-anchor="middle">near</text><text class="s" x="595" y="178" text-anchor="middle">far</text>
<text class="h" x="495" y="222" text-anchor="middle">Depth</text><text class="s" x="495" y="242" text-anchor="middle">distance from camera as grey</text>
<ellipse cx="100" cy="370" rx="26" ry="26" fill="#8080FF"/><circle cx="100" cy="370" r="4" fill="#26215C"/>
<ellipse cx="180" cy="370" rx="8" ry="26" fill="#FF8080"/><line x1="190" y1="370" x2="222" y2="370" stroke="#791F1F" stroke-width="1.5" marker-end="url(#m-ar)"/>
<ellipse cx="280" cy="388" rx="28" ry="8" fill="#80FF80"/><line x1="280" y1="378" x2="280" y2="342" stroke="#27500A" stroke-width="1.5" marker-end="url(#m-ar)"/>
<text class="s" x="100" y="422" text-anchor="middle">toward you</text><text class="s" x="190" y="422" text-anchor="middle">right</text><text class="s" x="280" y="422" text-anchor="middle">up</text>
<text class="h" x="185" y="472" text-anchor="middle">Normals</text><text class="s" x="185" y="492" text-anchor="middle">thinnest axis of each splat as RGB</text>
<g><ellipse cx="400" cy="355" rx="7" ry="5" fill="#E24B4A"/><ellipse cx="414" cy="365" rx="6" ry="4" fill="#EF9F27"/><ellipse cx="426" cy="352" rx="7" ry="4" fill="#E24B4A"/><ellipse cx="404" cy="372" rx="6" ry="4" fill="#FAC775"/><ellipse cx="420" cy="380" rx="7" ry="5" fill="#E24B4A"/><ellipse cx="436" cy="368" rx="6" ry="4" fill="#EF9F27"/><ellipse cx="398" cy="388" rx="6" ry="4" fill="#EF9F27"/><ellipse cx="434" cy="386" rx="6" ry="5" fill="#E24B4A"/><ellipse cx="448" cy="356" rx="6" ry="4" fill="#FAC775"/><ellipse cx="412" cy="396" rx="7" ry="4" fill="#E24B4A"/><ellipse cx="446" cy="380" rx="6" ry="4" fill="#EF9F27"/><ellipse cx="428" cy="400" rx="6" ry="4" fill="#FAC775"/></g>
<ellipse cx="540" cy="360" rx="36" ry="20" fill="#378ADD" opacity="0.85"/><ellipse cx="590" cy="392" rx="34" ry="18" fill="#185FA5" opacity="0.85"/><ellipse cx="528" cy="402" rx="26" ry="14" fill="#85B7EB" opacity="0.85"/>
<rect x="420" y="428" width="30" height="8" fill="#185FA5"/><rect x="450" y="428" width="30" height="8" fill="#378ADD"/><rect x="480" y="428" width="30" height="8" fill="#5DCAA5"/><rect x="510" y="428" width="30" height="8" fill="#FAC775"/><rect x="540" y="428" width="30" height="8" fill="#EF9F27"/><rect x="570" y="428" width="30" height="8" fill="#E24B4A"/>
<text class="s" x="420" y="452">coarse</text><text class="s" x="600" y="452" text-anchor="end">fine</text>
<text class="h" x="495" y="478" text-anchor="middle">Detail heat map</text><text class="s" x="495" y="498" text-anchor="middle">small, dense splats run hot</text>
</svg></div>
    <div class="cards4">
      <div class="mc"><h4>Colour</h4><p>Each splat stores a base colour plus spherical-harmonic (SH) terms that shift that colour depending on where the camera is. Large background splats often use these terms to fake reflections and lighting seen only from the training cameras, which is why backgrounds can streak with colour as you orbit.</p></div>
      <div class="mc"><h4>Depth</h4><p>Every splat is shaded by its distance along the camera's line of sight, near white and far dark. Because splats overlap and blend, the result is an averaged, slightly smeared depth rather than a hard surface: crisp on well-captured objects, uncertain in the background.</p></div>
      <div class="mc"><h4>Normals</h4><p>A splat is a flattened disc, so its thinnest axis is the direction its surface faces, shown as colour: towards you lavender, to the right pink, upward green. Smooth gradients mean coherent surfaces; noisy colour means the splats aren't sitting on a real surface.</p></div>
      <div class="mc"><h4>Detail heat map</h4><p>Combines each splat's size with how many splats share its patch of space. Small, tightly packed splats run hot, showing where training refined most; large, sparse ones run cool, usually backgrounds covered by a few broad strokes.</p></div>
    </div>
  </section>

  <section class="msec" id="m-mesh">
    <h3 class="mh">Meshing splats into planes, after TopoGS</h3>
    <div class="dgwrap"><svg class="dg" viewBox="0 0 680 320" role="img"><title>Planar meshing seen in section</title><desc>A wall meeting a floor. Splats grouped by facing direction, planes fitted and their corner solved exactly, then each plane trimmed to the corner.</desc>
<g class="fr"><rect x="40" y="40" width="180" height="210" rx="8"/><rect x="250" y="40" width="180" height="210" rx="8"/><rect x="460" y="40" width="180" height="210" rx="8"/></g>
<g fill="#D85A30" opacity="0.85"><ellipse cx="78" cy="80" rx="3" ry="8"/><ellipse cx="82" cy="100" rx="3" ry="8"/><ellipse cx="79" cy="120" rx="3" ry="8"/><ellipse cx="83" cy="140" rx="3" ry="8"/><ellipse cx="80" cy="160" rx="3" ry="8"/><ellipse cx="78" cy="180" rx="3" ry="8"/><ellipse cx="82" cy="198" rx="3" ry="8"/></g>
<g stroke="#993C1D" stroke-width="1"><line x1="82" y1="80" x2="94" y2="80"/><line x1="86" y1="100" x2="98" y2="100"/><line x1="83" y1="120" x2="95" y2="120"/><line x1="87" y1="140" x2="99" y2="140"/><line x1="84" y1="160" x2="96" y2="160"/><line x1="82" y1="180" x2="94" y2="180"/><line x1="86" y1="198" x2="98" y2="198"/></g>
<g fill="#1D9E75" opacity="0.85"><ellipse cx="102" cy="222" rx="8" ry="3"/><ellipse cx="122" cy="224" rx="8" ry="3"/><ellipse cx="142" cy="221" rx="8" ry="3"/><ellipse cx="162" cy="223" rx="8" ry="3"/><ellipse cx="182" cy="222" rx="8" ry="3"/><ellipse cx="202" cy="224" rx="8" ry="3"/></g>
<g stroke="#0F6E56" stroke-width="1"><line x1="102" y1="218" x2="102" y2="206"/><line x1="122" y1="220" x2="122" y2="208"/><line x1="142" y1="217" x2="142" y2="205"/><line x1="162" y1="219" x2="162" y2="207"/><line x1="182" y1="218" x2="182" y2="206"/><line x1="202" y1="220" x2="202" y2="208"/></g>
<ellipse cx="150" cy="95" rx="10" ry="2" fill="#888780" opacity="0.6" transform="rotate(35 150 95)"/><ellipse cx="185" cy="140" rx="10" ry="2" fill="#888780" opacity="0.6" transform="rotate(-50 185 140)"/>
<line x1="224" y1="145" x2="246" y2="145" class="ax" marker-end="url(#m-ar)"/>
<g opacity="0.25"><g fill="#D85A30"><ellipse cx="288" cy="80" rx="3" ry="8"/><ellipse cx="292" cy="100" rx="3" ry="8"/><ellipse cx="289" cy="120" rx="3" ry="8"/><ellipse cx="293" cy="140" rx="3" ry="8"/><ellipse cx="290" cy="160" rx="3" ry="8"/><ellipse cx="288" cy="180" rx="3" ry="8"/><ellipse cx="292" cy="198" rx="3" ry="8"/></g><g fill="#1D9E75"><ellipse cx="312" cy="222" rx="8" ry="3"/><ellipse cx="332" cy="224" rx="8" ry="3"/><ellipse cx="352" cy="221" rx="8" ry="3"/><ellipse cx="372" cy="223" rx="8" ry="3"/><ellipse cx="392" cy="222" rx="8" ry="3"/><ellipse cx="412" cy="224" rx="8" ry="3"/></g></g>
<line x1="290" y1="55" x2="290" y2="240" stroke="#D85A30" stroke-width="1.5" stroke-dasharray="5 4"/><line x1="262" y1="222" x2="422" y2="222" stroke="#1D9E75" stroke-width="1.5" stroke-dasharray="5 4"/>
<circle cx="290" cy="222" r="5" fill="#EF9F27" stroke="#854F0B" stroke-width="1"/>
<line x1="434" y1="145" x2="456" y2="145" class="ax" marker-end="url(#m-ar)"/>
<line x1="500" y1="75" x2="500" y2="222" stroke="#D85A30" stroke-width="4" stroke-linecap="round"/><line x1="500" y1="222" x2="626" y2="222" stroke="#1D9E75" stroke-width="4" stroke-linecap="round"/>
<circle cx="500" cy="222" r="5" fill="#EF9F27" stroke="#854F0B" stroke-width="1"/>
<text class="h" x="130" y="278" text-anchor="middle">Group by normal</text><text class="s" x="130" y="298" text-anchor="middle">splats cluster by facing</text>
<text class="h" x="340" y="278" text-anchor="middle">Fit and intersect</text><text class="s" x="340" y="298" text-anchor="middle">planes meet at a corner</text>
<text class="h" x="550" y="278" text-anchor="middle">Trim to the edge</text><text class="s" x="550" y="298" text-anchor="middle">clean, watertight planes</text>
</svg></div>
    <p class="mp">The mesher treats a reconstruction as a set of flat surfaces rather than a free-form skin. Because each splat is a flattened disc, its thinnest axis gives a reliable facing direction. Splats are first grouped by that direction (TopoGS uses mean-shift clustering on normals) and a plane is fitted to each group with RANSAC, so a wall and a floor become two planes even though their splats never quite meet at the corner, while floaters facing random directions are left out. Near-duplicate planes are merged and weak ones pruned. Next, every pair of planes whose boundaries actually touch is linked, scored by how closely the shared boundary splats hug the line between them, using the paper's weight w = exp(−(μ + σ²)/τ). Instead of trusting the noisy splats at the seam, the meeting line is solved exactly from the two plane equations, corners are taken where those lines cross, and each plane's outline is trimmed back to its shared corners and lines. The result is a light, structured planar model of bounded planes, intersection edges and corners, well suited to walls, floors and roofs; curved forms such as fruit or sculpture fall outside it.</p>
    <div class="dgwrap"><svg class="dg" viewBox="0 0 680 170" role="img"><title>Five stages of the planar mesher</title><desc>Regions, merge, adjacency, corners, trim. The first two extract regions, the last three assemble the structure.</desc>
<g class="pu"><rect x="40" y="40" width="104" height="56" rx="8"/><rect x="164" y="40" width="104" height="56" rx="8"/></g>
<g class="te"><rect x="288" y="40" width="104" height="56" rx="8"/><rect x="412" y="40" width="104" height="56" rx="8"/><rect x="536" y="40" width="104" height="56" rx="8"/></g>
<g class="put"><text class="h" x="92" y="64" text-anchor="middle">Regions</text><text x="92" y="84" text-anchor="middle">fit planes</text><text class="h" x="216" y="64" text-anchor="middle">Merge</text><text x="216" y="84" text-anchor="middle">join, prune</text></g>
<g class="tet"><text class="h" x="340" y="64" text-anchor="middle">Adjacency</text><text x="340" y="84" text-anchor="middle">which touch</text><text class="h" x="464" y="64" text-anchor="middle">Corners</text><text x="464" y="84" text-anchor="middle">solve exactly</text><text class="h" x="588" y="64" text-anchor="middle">Trim</text><text x="588" y="84" text-anchor="middle">clip, export</text></g>
<g class="ax"><line x1="146" y1="68" x2="162" y2="68" marker-end="url(#m-ar)"/><line x1="270" y1="68" x2="286" y2="68" marker-end="url(#m-ar)"/><line x1="394" y1="68" x2="410" y2="68" marker-end="url(#m-ar)"/><line x1="518" y1="68" x2="534" y2="68" marker-end="url(#m-ar)"/></g>
<rect x="40" y="124" width="12" height="12" rx="2" fill="#22303d" stroke="#7cc4ff" stroke-width="0.8"/><text class="s" x="60" y="134">Region extraction</text>
<rect x="200" y="124" width="12" height="12" rx="2" fill="#1f2023" stroke="#86abc9" stroke-width="0.8"/><text class="s" x="220" y="134">Structural assembly</text>
</svg></div>
    <div class="cards4">
      <div class="mc"><h4>Normal bandwidth</h4><p>How far apart two facing directions can be and still count as one group (stage 1). Raise it for rough or warped surfaces.</p></div>
      <div class="mc"><h4>Plane tolerance</h4><p>How far a splat may sit from its plane, as a share of the scene size (stages 1–2). Raise it for thick or noisy walls.</p></div>
      <div class="mc"><h4>Cell size and min region</h4><p>Cell size sets the grain of each plane's outline; min region prunes small patches, such as flat-enough pieces of a curved object.</p></div>
      <div class="mc"><h4>Adjacency</h4><p>How close two planes' edges must come to be joined (stage 3). Raise it where splats stop short of corners.</p></div>
    </div>
    <p class="note2">TopoGS itself trains from photographs with camera poses, a depth and normal predictor (Metric3D) and segmentation masks (SAM). Here its geometric stages run directly on a finished splat, with your selections standing in for the masks.</p>
  </section>

  <section class="msec" id="m-young">
    <h3 class="mh">Playing with splats, after Michael Young</h3>
    <p class="mp">Michael Young (Cooper Union; Young &amp; Ayata) treats realism as an aesthetic project rather than a matter of accuracy: for him it matters most when it exposes the gap between reality and its representation, producing an "aesthetics of doubt". His book <i>Reality Modeled After Images</i> is organised around poché, entourage and mosaïque, with chapters on the politics of the seam and the strangeness of depth. In <i>The Turned Room</i> (American Academy in Rome, 2023) he built photogrammetry point clouds of a studio, around 25 million points each, extracted views at three resolutions and overlaid them as colour-field studies. Young works with point clouds rather than Gaussian splats, but splats extend his material: each mark now also has a size, an orientation and a colour that changes with the viewpoint. Each idea below has matching experiments in the <a href="#" data-close>Playing with splats</a> bar beside the viewer.</p>
    <div class="ycards">
      <div class="yc"><h4>Resolution → realism and abstraction</h4><p><b>Young:</b> resolution sets how dense the marks are, and moving from detailed to loosely defined areas shifts the image between realism and abstraction.</p><p><b>With splats:</b> the heat map shows exactly where training judged the world worth detail. Dissolve the scene with <i>Hide below</i>, enlarge the splats into brushstrokes, or invert the hierarchy by deleting the finest splats on the subject so it becomes the blurriest thing in view. Render the same view at several thresholds and overlay them as colour fields.</p></div>
      <div class="yc"><h4>Figure and ground → marks without contours</h4><p><b>Young:</b> a scan treats object and surroundings alike, turning the room into "a homogeneous field of colored marks in a matrix", with no figure defined by a contour.</p><p><b>With splats:</b> splats are edgeless; surfaces only emerge where many discs agree on a direction. Pull a "figure" out by orientation rather than outline, such as every splat facing the light, or select by colour across objects so separate things become one figure.</p></div>
      <div class="yc"><h4>The seam → montage-entourage</h4><p><b>Young:</b> the seam where different modes of representation meet is a site with aesthetic and political weight.</p><p><b>With splats:</b> the planar mesh imposes the edges, corners and planes splats lack. Overlaid, it sets a crisp architectural model inside a soft, painterly cloud: a literal seam between representations. Keep the mesh where it fails, on curved forms, so the tool's assumptions show.</p></div>
      <div class="yc"><h4>Depth → the strangeness of depth</h4><p><b>Young:</b> in a scan, depth is a computational approximation drawn from differences in colour patterns; in <i>The Turned Room</i> each object was turned against gravity until it was unclear whether the object, the model or the room had turned.</p><p><b>With splats:</b> the depth view shows that approximation directly, blended and uncertain. <i>Flatten to plane</i> collapses a volume back into a picture plane, a kind of digital poché; the up-axis toggle turns the whole scan.</p></div>
      <div class="yc"><h4>View-dependent colour → images, not objects</h4><p><b>Young:</b> contemporary reality is increasingly modelled after images rather than the other way round.</p><p><b>With splats:</b> a splat's colour is not a material fact but a memory of how it looked from the training cameras. Compare the base colour (the object) with full SH (the image), strip view-dependence from the figure but not the ground, and treat floaters and needles as evidence of the apparatus rather than errors to clean.</p></div>
    </div>
    <p class="mp">Young also notes that these formal questions of resolution, colour pattern and figure/ground now serve petroleum extraction, military targeting, forensic reconstruction and police surveillance, and argues that architects should claim a working space within imaging technology between observation and speculation. Used this way, the inspector's diagnostic views become design material rather than quality control.</p>
  </section>

  <section class="msec" id="m-refs">
    <h3 class="mh">References</h3>
    <ul class="refs">
      <li>Pan, S., Chen, J., Liu, Y. and Huang, H. <i>TopoGS: Planar Reconstruction via Topology-aware 3D Gaussian Splatting.</i> arXiv:2607.16838. <a href="https://arxiv.org/html/2607.16838v1">arxiv.org/html/2607.16838v1</a></li>
      <li>Young, M. (2021) <i>Reality Modeled After Images: Architecture and Aesthetics after the Digital Image.</i> Routledge. <a href="https://www.routledge.com/Reality-Modeled-After-Images-Architecture-and-Aesthetics-after-the-Digital/Young/p/book/9780367711832">routledge.com</a></li>
      <li>Young, M. (2015) <i>The Estranged Object.</i> Graham Foundation. Quoted in ACSA 109th Annual Meeting proceedings. <a href="https://acsa-arch.org/proceedings/Annual%20Meeting%20Proceedings/ACSA.AM.109/ACSA.AM.109.57.pdf">acsa-arch.org</a></li>
      <li>Young, M. (2023) <i>The Turned Room.</i> Exhibition, The Cooper Union. <a href="https://cooper.edu/architecture/exhibitions/turned-room">cooper.edu</a></li>
      <li>Kerbl, B., Kopanas, G., Leimkühler, T. and Drettakis, G. (2023) <i>3D Gaussian Splatting for Real-Time Radiance Field Rendering.</i> ACM Transactions on Graphics 42(4).</li>
    </ul>
  </section>
`;

const THEORY_CSS = `#si-theory{--bg:#1f2023;--rail:#27292d;--ink:#bfe3ff;--mute:#86abc9;--line:#4d6478;--acc:#7cc4ff;position:fixed;inset:0;z-index:200;background:rgba(15,16,18,.72);display:flex;justify-content:center;align-items:stretch;padding:28px;box-sizing:border-box}
#si-theory[hidden]{display:none}
#si-theory .si-theory-panel{position:relative;width:min(1100px,100%);background:var(--bg);border:1px solid var(--line);border-radius:10px;overflow:auto;color:var(--ink);font-family:Geist,system-ui,sans-serif;user-select:text}
#si-theory .si-theory-close{position:sticky;top:12px;float:right;margin:12px 12px 0 0;z-index:2;font:inherit;font-size:13px;color:var(--ink);background:var(--rail);border:1px solid var(--line);border-radius:6px;padding:6px 12px;cursor:pointer}
#si-theory .si-theory-close:hover{border-color:var(--acc)}
#si-theory .lede{color:var(--mute);max-width:68ch;margin:0 0 22px;font-size:15px;line-height:1.55}
#si-theory a{color:var(--acc)}
#si-theory *{font-size:revert}
/* method page */
#si-theory .si-theory-body{max-width:1040px;margin:0 auto;padding:clamp(20px,3vw,40px) max(4vw,16px) 64px}
#si-theory .si-theory-body h2.title{font-size:clamp(26px,3.4vw,40px);line-height:1.08;font-weight:600;margin:0 0 6px;text-wrap:balance;letter-spacing:-.02em}
.jump{display:flex;gap:6px;flex-wrap:wrap;margin:4px 0 8px}.jump a{color:var(--ink);text-decoration:none;border:1px solid var(--line);border-radius:999px;padding:6px 12px;font-size:13px}
.jump a:hover{border-color:var(--acc)}
.msec{padding:28px 0 8px;border-top:1px solid var(--line);margin-top:20px}
.mh{font-size:22px;font-weight:600;margin:0 0 10px;letter-spacing:-.01em}
.mp{max-width:72ch;margin:0 0 16px;font-size:16px;line-height:1.6}
.note2{font-size:13px;color:var(--mute);max-width:72ch}
.dgwrap{background:var(--rail);border:1px solid var(--line);border-radius:10px;padding:8px;margin:12px 0 18px}
.dg{display:block;width:100%;height:auto}
.dg text{font:13px Geist,system-ui,sans-serif;fill:var(--ink)}.dg text.s{fill:var(--mute);font-size:12px}.dg text.h{font-weight:600;font-size:14px}
.dg .fr rect{fill:none;stroke:var(--line);stroke-dasharray:4 4}.dg .ax,.dg .ax line{stroke:var(--mute);stroke-width:1.5}
.dg .pu rect{fill:#22303d;stroke:#7cc4ff;stroke-width:.8}.dg .te rect{fill:#1f2023;stroke:#86abc9;stroke-width:.8}
.dg .put text{fill:#bfe3ff}.dg .tet text{fill:#bfe3ff}.dg .put text:not(.h),.dg .tet text:not(.h){font-size:12px;opacity:.85}
.cards4{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-bottom:12px}
.mc,.yc{background:var(--rail);border:1px solid var(--line);border-radius:10px;padding:14px 16px}
.mc h4,.yc h4{margin:0 0 6px;font-size:15px;font-weight:600;color:var(--ink)}.mc p{margin:0;font-size:14px;color:var(--mute);line-height:1.55}
.ycards{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;margin-bottom:18px}
.yc p{margin:0 0 8px;font-size:14px;line-height:1.55}.yc b{font-weight:600}
.try{display:flex;gap:6px;flex-wrap:wrap;margin-top:10px}.try button{border-color:var(--acc);color:var(--acc);font-weight:500}.try button:hover{background:var(--acc);color:#1f2023}
.refs{padding-left:18px;font-size:14px;line-height:1.6;max-width:80ch}.refs a{color:var(--acc);overflow-wrap:anywhere}
@media(max-width:900px){.cards4{grid-template-columns:repeat(2,minmax(0,1fr))}.ycards{grid-template-columns:minmax(0,1fr)}}
@media(max-width:600px){.cards4{grid-template-columns:minmax(0,1fr)}}
`;

export { THEORY_HTML, THEORY_CSS };
