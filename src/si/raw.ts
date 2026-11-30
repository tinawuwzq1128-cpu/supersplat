// Splat Inspector's view of a layer: its gaussians as plain arrays, in the
// layer's own (file) coordinates, one entry per live instance. Read from the
// resource's retained chunk source, the authoritative CPU copy of the file,
// so it is the data as loaded; the instance list supplies which rows are live,
// selected or hidden. Per-instance transforms made with the transform tools
// are not applied.
import type { Splat } from '../splat';

const SH_REST_COUNTS = [0, 9, 24, 45, 72];

type RawSplats = {
    label: string;
    // live instances
    n: number;
    // the static row each instance reads
    row: Uint32Array;
    // per instance: 1 selected, 2 hidden (locked)
    flags: Uint8Array;
    pos: Float32Array;
    // w, x, y, z
    rot: Float32Array;
    // linear standard deviations
    scale: Float32Array;
    // base colour, 0..1 (unclamped)
    dc: Float32Array;
    // linear opacity
    op: Float32Array;
    // shortest axis, and its ratio to the middle axis
    nrm: Float32Array;
    flat: Float32Array;
    // SH: coefficients per channel (nC), raw f_rest by static row, channel-major
    nC: number;
    restCount: number;
    rest: Float32Array;
    // per instance SH energy, and total energy per band (1, 2, 3+)
    energy: Float32Array;
    band: number[];
};

const readRaw = async (splat: Splat): Promise<RawSplats> => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const resource = splat.resource as any;
    const source = resource.source;
    const numRows: number = resource.numRows;
    const bands: number = resource.shBands;
    const restCount = SH_REST_COUNTS[bands] ?? 0;
    const nC = restCount / 3;
    const colorStride = 3 + restCount;

    const rPos = new Float32Array(numRows * 3);
    const rGeo = new Float32Array(numRows * 8);
    const rDc = new Float32Array(numRows * 3);
    const rest = new Float32Array(numRows * restCount);

    await resource.forEachChunk(
        source,
        ['position', 'geometric', 'color'],
        (base: number, count: number, chunks: Record<string, { data: ArrayBuffer }>) => {
            rPos.set(new Float32Array(chunks.position.data, 0, count * 3), base * 3);
            rGeo.set(new Float32Array(chunks.geometric.data, 0, count * 8), base * 8);
            const color = new Float32Array(chunks.color.data, 0, count * colorStride);
            for (let i = 0; i < count; i++) {
                const c = i * colorStride;
                const r = base + i;
                rDc[r * 3] = color[c];
                rDc[r * 3 + 1] = color[c + 1];
                rDc[r * 3 + 2] = color[c + 2];
                if (restCount) rest.set(color.subarray(c + 3, c + 3 + restCount), r * restCount);
            }
        }
    );

    const SH_C0 = 0.28209479177387814;
    const instances = splat.instances;
    const n = instances.count;
    const row = instances.sourceRow.slice(0, n);
    const flags = instances.flags.slice(0, n);
    const pos = new Float32Array(n * 3);
    const rot = new Float32Array(n * 4);
    const scale = new Float32Array(n * 3);
    const dc = new Float32Array(n * 3);
    const op = new Float32Array(n);
    const nrm = new Float32Array(n * 3);
    const flat = new Float32Array(n);
    const energy = new Float32Array(n);
    const band = [0, 0, 0];

    for (let i = 0; i < n; i++) {
        const r = row[i];
        pos[i * 3] = rPos[r * 3];
        pos[i * 3 + 1] = rPos[r * 3 + 1];
        pos[i * 3 + 2] = rPos[r * 3 + 2];
        // geometric: rot w, x, y, z, log scale x3, linear opacity
        const g = r * 8;
        let w = rGeo[g];
        let x = rGeo[g + 1];
        let y = rGeo[g + 2];
        let z = rGeo[g + 3];
        const l = Math.hypot(w, x, y, z) || 1;
        w /= l;
        x /= l;
        y /= l;
        z /= l;
        rot[i * 4] = w;
        rot[i * 4 + 1] = x;
        rot[i * 4 + 2] = y;
        rot[i * 4 + 3] = z;
        const s = [Math.exp(rGeo[g + 4]), Math.exp(rGeo[g + 5]), Math.exp(rGeo[g + 6])];
        scale[i * 3] = s[0];
        scale[i * 3 + 1] = s[1];
        scale[i * 3 + 2] = s[2];
        op[i] = Math.min(1, Math.max(0, rGeo[g + 7]));
        for (let k = 0; k < 3; k++) dc[i * 3 + k] = 0.5 + SH_C0 * rDc[r * 3 + k];

        // the shortest axis is the splat's normal
        const order = [0, 1, 2].sort((a, b) => s[a] - s[b]);
        const k = order[0];
        const axes = [
            [1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)],
            [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)],
            [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)]
        ];
        nrm[i * 3] = axes[k][0];
        nrm[i * 3 + 1] = axes[k][1];
        nrm[i * 3 + 2] = axes[k][2];
        flat[i] = s[order[0]] / (s[order[1]] + 1e-12);

        let e = 0;
        for (let j = 0; j < nC; j++) {
            const bb = j < 3 ? 0 : j < 8 ? 1 : 2;
            for (let c = 0; c < 3; c++) {
                const v = rest[r * restCount + c * nC + j];
                e += v * v;
                band[bb] += v * v;
            }
        }
        energy[i] = Math.sqrt(e);
    }

    return {
        label: splat.name ?? 'splat',
        n,
        row,
        flags,
        pos,
        rot,
        scale,
        dc,
        op,
        nrm,
        flat,
        nC,
        restCount,
        rest,
        energy,
        band
    };
};

// a standard 3DGS .ply (binary, float) from rows of gaussians in file coordinates
type GaussianRow = {
    pos: ArrayLike<number>;
    // linear scales
    scale: ArrayLike<number>;
    // w, x, y, z
    rot: ArrayLike<number>;
    // base colour 0..1
    dc: ArrayLike<number>;
    op: number;
    // channel-major f_rest, length 3 * nC (or empty)
    rest?: ArrayLike<number>;
};

const writePly = (rows: GaussianRow[], nC: number, comment = 'Splat Inspector Studio') => {
    const SH_C0 = 0.28209479177387814;
    const M = nC * 3;
    const props = [
        'x',
        'y',
        'z',
        'nx',
        'ny',
        'nz',
        'f_dc_0',
        'f_dc_1',
        'f_dc_2',
        ...Array.from({ length: M }, (_, j) => `f_rest_${j}`),
        'opacity',
        'scale_0',
        'scale_1',
        'scale_2',
        'rot_0',
        'rot_1',
        'rot_2',
        'rot_3'
    ];
    const header = `ply\nformat binary_little_endian 1.0\ncomment ${comment}\nelement vertex ${rows.length}\n${props
        .map((p) => `property float ${p}`)
        .join('\n')}\nend_header\n`;
    const stride = props.length;
    const out = new Float32Array(rows.length * stride);
    rows.forEach((r, i) => {
        const b = i * stride;
        out[b] = r.pos[0];
        out[b + 1] = r.pos[1];
        out[b + 2] = r.pos[2];
        for (let k = 0; k < 3; k++) out[b + 6 + k] = (r.dc[k] - 0.5) / SH_C0;
        if (r.rest) for (let j = 0; j < M; j++) out[b + 9 + j] = r.rest[j] ?? 0;
        const o = b + 9 + M;
        const a = Math.min(Math.max(r.op, 1e-6), 1 - 1e-6);
        out[o] = Math.log(a / (1 - a));
        for (let k = 0; k < 3; k++) out[o + 1 + k] = Math.log(Math.max(r.scale[k], 1e-12));
        for (let k = 0; k < 4; k++) out[o + 4 + k] = r.rot[k];
    });
    const h = new TextEncoder().encode(header);
    const bytes = new Uint8Array(h.length + out.byteLength);
    bytes.set(h);
    bytes.set(new Uint8Array(out.buffer), h.length);
    return bytes;
};

export { readRaw, writePly };
export type { RawSplats, GaussianRow };
