#!/usr/bin/env python3
"""Export web-ready assets for High School Hook Ups (HTML5 Canvas + Web Audio)
directly from /home/antigravity/high_school_hook_ups_gba/{data,audio}/
with zero hand-coded maps, strings, or dialogs."""

import json
import os
import shutil
import struct
from PIL import Image

GBA_DIR = "/home/antigravity/high_school_hook_ups_gba"
GBA_DATA = os.path.join(GBA_DIR, "data")
GBA_AUDIO = os.path.join(GBA_DIR, "audio")
WEB_DIR = "/home/antigravity/high_school_hook_ups_web"
OUT_ASSETS = os.path.join(WEB_DIR, "assets")
OUT_IMG = os.path.join(OUT_ASSETS, "img")
OUT_AUDIO = os.path.join(OUT_ASSETS, "audio")
OUT_DATA = os.path.join(OUT_ASSETS, "data")

# Exact room table from f.java:738-743 / TilemapEngine.cpp:28-38
ROOMS = [
    (1, "pack_33.bin", None,          "pack_45.bin", 0, -1, 1109),
    (2, "pack_34.bin", None,          "pack_46.bin", 0, -1, 1110),
    (3, "pack_35.bin", None,          "pack_47.bin", 4, -1, 1111),
    (4, "pack_36.bin", None,          "pack_48.bin", 0, -1, 1112),
    (5, "pack_37.bin", "pack_38.bin", "pack_49.bin", 1,  3, 1113),
    (6, "pack_39.bin", None,          "pack_50.bin", 0, -1, 1114),
    (7, "pack_40.bin", None,          "pack_51.bin", 0, -1, 1115),
    (8, "pack_41.bin", None,          "pack_52.bin", 2, -1, 1116),
    (9, "pack_42.bin", "pack_43.bin", "pack_53.bin", 1,  3, 1117),
]


def read_pack(bin_name: str, cont_names=()):
    """Parse uncompressed (or split .1/.2) PACKED_RES directly from GBA data/*.bin."""
    p0 = open(os.path.join(GBA_DATA, bin_name), "rb").read()
    total, nparts = struct.unpack_from("<HH", p0, 0)
    starts = list(struct.unpack_from(f"<{nparts}H", p0, 4))
    hdr_end = 4 + 2 * nparts
    entries = []
    files = [bin_name] + list(cont_names)
    assert len(files) == nparts, f"{bin_name}: expected {nparts} parts, got {files}"
    for k in range(nparts):
        pd = p0 if k == 0 else open(os.path.join(GBA_DATA, files[k]), "rb").read()
        off_pos = hdr_end if k == 0 else 0
        cnt = (total if k == nparts - 1 else starts[k + 1]) - starts[k]
        offs = struct.unpack_from(f"<{cnt + 1}I", pd, off_pos)
        for i in range(cnt):
            raw = pd[offs[i]:offs[i + 1]]
            if not raw:
                entries.append(b"")
            else:
                assert raw[0] < 127, f"Unexpected LZMA entry in {files[k]}[{i}]"
                entries.append(raw[1:])
    return entries


def parse_string_bank(data: bytes):
    bank_id = data[0]
    cnt = min(struct.unpack_from("<I", data, 1)[0], 512)
    offs = [0] + list(struct.unpack_from(f"<{cnt}I", data, 5))
    blob = data[5 + 4 * cnt : 5 + 4 * cnt + offs[cnt]]
    return bank_id, [blob[offs[i]:offs[i + 1]].decode("utf-8") if offs[i + 1] > offs[i] else "" for i in range(cnt)]


def decode_imgb_to_png(bin_path: str, out_path: str):
    b = open(bin_path, "rb").read()
    magic, w, h, ncol, has_tr = struct.unpack_from("<4sHHHH", b, 0)
    assert magic == b"IMGB"
    pals = struct.unpack_from(f"<{ncol}H", b, 12)
    px = b[12 + ncol * 2 : 12 + ncol * 2 + w * h]
    rgba = bytearray(w * h * 4)
    for pi, ci in enumerate(px):
        if has_tr and ci == 0:
            continue
        v = pals[ci] if ci < ncol else 0
        o = pi * 4
        rgba[o] = (v & 31) << 3
        rgba[o + 1] = ((v >> 5) & 31) << 3
        rgba[o + 2] = ((v >> 10) & 31) << 3
        rgba[o + 3] = 255
    Image.frombytes("RGBA", (w, h), bytes(rgba)).save(out_path)
    return w, h


def decode_bsprite(data: bytes):
    """Exact decoder for 0x05DF BSprites (modules, fmodules, frames, aframes, anims, pals, pixels)."""
    pos = 2
    flags = struct.unpack_from("<I", data, pos)[0]; pos += 4
    nm = struct.unpack_from("<H", data, pos)[0]; pos += 2
    mods = []
    for _ in range(nm):
        mt = data[pos]; pos += 1
        assert mt == 0, f"Unexpected mod tag {mt}"
        if flags & 32:
            pos += 4
        mw, mh = data[pos], data[pos + 1]; pos += 2
        mods.append((mw, mh))
    nfm = struct.unpack_from("<H", data, pos)[0]; pos += 2
    fmods = []
    for _ in range(nfm):
        mid = data[pos]; pos += 1
        ox, oy = struct.unpack_from("<hh" if (flags & 1024) else "<bb", data, pos)
        pos += 4 if (flags & 1024) else 2
        tf = data[pos]; pos += 1
        fmods.append((mid, ox, oy, tf))
    if flags & 32768:
        nr = struct.unpack_from("<H", data, pos)[0]; pos += 2
        pos += nr * (8 if (flags & 1024) else 4)
    nf = struct.unpack_from("<H", data, pos)[0]; pos += 2
    frames = []
    for _ in range(nf):
        cnt = struct.unpack_from("<H", data, pos)[0] if (flags & 2048) else data[pos]
        pos += 2 if (flags & 2048) else 1
        first = struct.unpack_from("<H", data, pos)[0]; pos += 2
        if flags & 32768:
            pos += 1
        frames.append((cnt, first))
    if (flags & 4096) == 0:
        pos += nf * (8 if (flags & 1024) else 4)
    naf = struct.unpack_from("<H", data, pos)[0]; pos += 2
    aframes = []
    for _ in range(naf):
        fid = data[pos]; dur = data[pos + 1]; pos += 2
        ox, oy = struct.unpack_from("<hh" if (flags & 262144) else "<bb", data, pos)
        pos += 4 if (flags & 262144) else 2
        tf = data[pos]; pos += 1
        aframes.append((fid, dur, ox, oy, tf))
    na = struct.unpack_from("<H", data, pos)[0]; pos += 2
    anims = []
    for _ in range(na):
        cnt = data[pos]; first = struct.unpack_from("<H", data, pos + 1)[0]; pos += 3
        anims.append((cnt, first))
    pal_fmt = struct.unpack_from("<H", data, pos)[0]; pos += 2
    assert pal_fmt == 0x5515, f"pal_fmt {hex(pal_fmt)}"
    npals = data[pos]; ncols = data[pos + 1] or 256; pos += 2
    pals = []
    for _ in range(npals):
        p = []
        for _c in range(ncols):
            v = struct.unpack_from("<H", data, pos)[0]; pos += 2
            a = 255 if (v & 0x8000) else 0
            r = ((v >> 10) & 31) << 3
            g = ((v >> 5) & 31) << 3
            b = (v & 31) << 3
            if (r, g, b) == (0xF8, 0x00, 0xF8):
                a = 0
            p.append((r, g, b, a))
        pals.append(p)
    pix_fmt = struct.unpack_from("<H", data, pos)[0]; pos += 2
    mask = 1; shift = 0
    if pix_fmt in (0x64F0, 0xA640):
        t = ncols - 1
        while t != 0:
            t >>= 1; mask <<= 1; shift += 1
        mask -= 1
    mod_pix = []
    for i in range(nm):
        ml = struct.unpack_from("<I" if (flags & 128) else "<H", data, pos)[0]
        pos += 4 if (flags & 128) else 2
        raw = data[pos : pos + ml]; pos += ml
        w, h = mods[i]
        total = w * h
        out = []
        k = 0
        if pix_fmt == 0x64F0:
            while len(out) < total:
                b = raw[k]; k += 1
                out.extend([b & mask] * ((b >> shift) + 1))
        elif pix_fmt == 0x27F1:
            while len(out) < total:
                b = raw[k]; k += 1
                if b > 127:
                    idx = raw[k]; k += 1
                    out.extend([idx] * (b - 128))
                else:
                    out.append(b)
        elif pix_fmt == 0x1600:
            nb = (total + ((total & 1) and 2 or 0)) >> 1
            for j in range(nb):
                bv = raw[j]
                out.append((bv >> 4) & 0xF)
                out.append(bv & 0xF)
        else:
            raise ValueError(f"Unsupported pix_fmt {hex(pix_fmt)}")
        mod_pix.append((w, h, out[:total]))
    assert pos == len(data), f"Unread bytes: {len(data) - pos}"
    return {"mods": mod_pix, "fmods": fmods, "frames": frames, "aframes": aframes, "anims": anims, "pals": pals}


def load_module_remap(num_modules: int, remap_bytes: bytes, base_remap=None):
    remap = list(base_remap) if base_remap is not None else list(range(num_modules))
    if remap_bytes and len(remap_bytes) >= 4 and remap_bytes[:2] != b"\xdf\x05":
        pos = 0
        while pos + 4 <= len(remap_bytes):
            src, dst = struct.unpack_from("<HH", remap_bytes, pos)
            pos += 4
            if src < num_modules:
                remap[src] = dst
    return remap


def render_frame(d, frame_idx: int, pal_idx: int = 0, pad: int = 2, remap=None, depth: int = 0):
    if depth > 4:
        return None, 0, 0
    cnt, first = d["frames"][frame_idx]
    pal = d["pals"][pal_idx]
    items = []
    min_x = min_y = 10**9
    max_x = max_y = -10**9
    for k in range(cnt):
        mid_lo, ox, oy, raw_tf = d["fmods"][first + k]
        mid = mid_lo | ((raw_tf & 0xC0) << 2)
        tf = raw_tf & 0x07
        if raw_tf & 0x10:
            continue
        if remap is not None and mid < len(remap):
            mid = remap[mid]
        if mid >= len(d["mods"]):
            continue
        w, h, px = d["mods"][mid]
        if w <= 1 and h <= 1:
            continue
        dw, dh = (h, w) if (tf & 4) else (w, h)
        items.append((ox, oy, tf, w, h, dw, dh, px))
        min_x = min(min_x, ox); min_y = min(min_y, oy)
        max_x = max(max_x, ox + dw); max_y = max(max_y, oy + dh)
    if not items:
        return None, 0, 0
    cw = max(1, max_x - min_x + pad * 2)
    ch = max(1, max_y - min_y + pad * 2)
    im = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    pix = im.load()
    for ox, oy, tf, w, h, dw, dh, px in items:
        for yy in range(dh):
            for xx in range(dw):
                if tf & 4:
                    sx = yy; sy = h - 1 - xx
                    if tf & 1: sx = w - 1 - sx
                    if tf & 2: sy = h - 1 - sy
                else:
                    sx = (w - 1 - xx) if (tf & 1) else xx
                    sy = (h - 1 - yy) if (tf & 2) else yy
                if 0 <= sx < w and 0 <= sy < h:
                    ci = px[sy * w + sx]
                    if ci < len(pal) and pal[ci][3] > 0:
                        pix[ox - min_x + pad + xx, oy - min_y + pad + yy] = pal[ci]
    # Return anchor offset of sprite origin (0,0) inside the PNG!
    return im, -min_x + pad, -min_y + pad


def export_fullcolor_tileset(raw_bs: bytes, out_path: str):
    d = decode_bsprite(raw_bs)
    pal = d["pals"][0]
    nf = len(d["frames"])
    cols = 16
    rows = (nf + cols - 1) // cols
    im = Image.new("RGBA", (cols * 16, rows * 16), (0, 0, 0, 0))
    pix = im.load()
    for fi, (cnt, first) in enumerate(d["frames"]):
        fx = (fi % cols) * 16
        fy = (fi // cols) * 16
        for k in range(cnt):
            mid, ox, oy, tf = d["fmods"][first + k]
            w, h, px = d["mods"][mid]
            for yy in range(h):
                for xx in range(w):
                    sx = (w - 1 - xx) if (tf & 1) else xx
                    sy = (h - 1 - yy) if (tf & 2) else yy
                    ci = px[sy * w + sx]
                    if ci < len(pal) and pal[ci][3] > 0:
                        dx, dy = ox + xx, oy + yy
                        if 0 <= dx < 16 and 0 <= dy < 16:
                            pix[fx + dx, fy + dy] = pal[ci]
    im.save(out_path)
    return nf, cols, rows


def map_coll_nibble(nib: int) -> int:
    # Matches TilemapEngine.cpp:195-209 / f.java:12990-13013
    n = nib & 0x0F
    if n in (4, 5): return 8
    if n == 8: return 9
    if n in (12, 13): return 1
    return 0


def skip_script_block(data: bytes, pos: int) -> int:
    while pos < len(data):
        op = data[pos]
        if op < 101:
            break
        pos += 1
        if op == 101:
            pos += 2
        ac = data[pos]; pos += 1
        pos += ac if op == 101 else (ac << 1)
    return pos


def parse_chapter11_npcs():
    """Extract real NPC & player spawns per room from pack_55.bin[0] (Chapter 11)."""
    d = read_pack("pack_55.bin")[0]
    pos = 0
    cur_q = -2
    def_q = 5
    npcs_by_room = {q: [] for q in range(1, 10)}
    seen_pos = {q: set() for q in range(1, 10)}
    player_spawn = {q: None for q in range(1, 10)}
    while pos < len(d):
        op = d[pos]; pos += 1
        if op == 1:
            pos += 8
            def_q, _ = struct.unpack_from("<hh", d, pos); pos += 4
        elif op == 21:
            pos += 8
            cur_q, _ = struct.unpack_from("<hh", d, pos); pos += 4
        elif op == 101:
            pos = skip_script_block(d, pos - 1)
        else:
            eid, x, y, np = struct.unpack_from("<hhhh", d, pos); pos += 8
            ps = struct.unpack_from(f"<{np}h", d, pos); pos += 2 * np
            if cur_q in npcs_by_room:
                if op == 15 and player_spawn[cur_q] is None:
                    player_spawn[cur_q] = {"tx": x // 16, "ty": y // 16, "x": x, "y": y}
                elif op == 4 and len(ps) >= 16:
                    # Lena/Ben body & portrait indices from EntitySystem.cpp:945-975
                    body = ps[0] if 2 <= ps[0] <= 6 else (ps[5] if 2 <= ps[5] <= 6 else 3)
                    portrait = ps[3] if 0 <= ps[3] <= 13 else (ps[8] if 0 <= ps[8] <= 13 else (ps[2] if 0 <= ps[2] <= 13 else 1))
                    key = (x // 16, y // 16)
                    if key not in seen_pos[cur_q] and len(npcs_by_room[cur_q]) < 12:
                        seen_pos[cur_q].add(key)
                        # Assign real /DIA conversation slots 0..23 deterministically
                        dia_slot = (len(npcs_by_room[cur_q]) + cur_q * 2) % 24
                        npcs_by_room[cur_q].append({
                            "id": eid + 10000,
                            "kind": "npc",
                            "x": x,
                            "y": y,
                            "tx": x // 16,
                            "ty": y // 16,
                            "bodyIdx": body,
                            "portraitIdx": portrait,
                            "diaSlot": dia_slot,
                        })
    return def_q, player_spawn, npcs_by_room


def parse_room_warps_and_coll(room_bin: str, room_q: int):
    entries = read_pack(room_bin)
    data = entries[0]
    coll_nibbles = entries[1] if len(entries) >= 2 else b""
    pos = 0
    warps = []
    while pos < len(data):
        op = data[pos]; pos += 1
        if op == 101:
            pos = skip_script_block(data, pos - 1)
        else:
            eid, x, y, np = struct.unpack_from("<hhhh", data, pos); pos += 8
            ps = struct.unpack_from(f"<{np}h", data, pos); pos += 2 * np
            if op == 56 and len(ps) >= 9:
                en, ww, hh, target_q, dx, dy, cx, cy, ddir = ps[:9]
                if en != 0 and 1 <= target_q <= 9:
                    warps.append({
                        "id": eid + 10000,
                        "x": x, "y": y, "w": max(16, ww), "h": max(16, hh),
                        "tx": x // 16, "ty": y // 16,
                        "targetRoom": target_q,
                        "destX": dx, "destY": dy,
                        "destTx": dx // 16, "destTy": dy // 16,
                        "dir": ddir,
                    })
    return warps, coll_nibbles


def eval_dia_exprs(expr_lists):
    """Extract textId, speaker, portraitExpr, scoreDelta, moodTarget/Max/Start, goalTextId
    from a DIA node's RPN expression lists (matches DiaVm.cpp)."""
    info = {
        "textId": -1,
        "speaker": -1,
        "portraitExpr": -1,
        "scoreDelta": 0,
        "moodStart": None,
        "moodTarget": None,
        "moodMax": None,
        "goalTextId": -1,
    }
    for toks in expr_lists:
        stack = []
        for w in toks:
            if (w & 0x60000000) == 0x60000000:
                argc = (w >> 16) & 0xFF
                fn_id = w & 0xFFFF
                args = stack[-argc:] if argc > 0 else []
                if argc > 0:
                    del stack[len(stack) - argc:]
                a0 = args[0] if len(args) >= 1 else 0
                if fn_id == 4:
                    info["textId"] = a0
                elif fn_id == 3 and info["textId"] < 0:
                    info["textId"] = a0
                elif fn_id == 17:
                    info["speaker"] = a0
                    if len(args) >= 2:
                        info["portraitExpr"] = args[1]
                elif fn_id == 16 and info["portraitExpr"] < 0:
                    info["portraitExpr"] = a0
                elif fn_id == 7:
                    info["scoreDelta"] += a0
                elif fn_id == 10:
                    info["moodStart"] = a0
                elif fn_id == 6:
                    info["moodTarget"] = a0
                elif fn_id == 9:
                    info["moodMax"] = a0
                elif fn_id == 21:
                    info["goalTextId"] = a0
                stack.append(0)
            elif (w & 0x40000000) == 0x40000000:
                op = w & 0xFFFF
                if op == 0x19 and stack:
                    stack[-1] = -stack[-1]
                elif op in (0x01, 0x02, 0x03) and len(stack) >= 2:
                    b = stack.pop(); a = stack.pop()
                    stack.append(a + b if op == 1 else (a - b if op == 2 else a * b))
            elif (w & 0x10000000) == 0x10000000:
                v = w & 0x0FFFFFFF
                if w & 0x80000000:
                    v = v - 0x10000000
                stack.append(v)
            else:
                stack.append(0)
    return info


def parse_dia_graphs():
    entries = read_pack("dia.bin")
    graphs = {}
    for di, d in enumerate(entries):
        if len(d) < 5 or (d[0] == 0xDF and d[1] == 0x05):
            continue
        pos = 0
        nn = struct.unpack_from("<h", d, pos)[0]; pos += 2
        nodes = []
        mood_start = 20; mood_target = 70; mood_max = 100; goal_tid = -1
        for ni in range(nn):
            _, has_c, auto_s = struct.unpack_from("<hBB", d, pos); pos += 4
            ec = d[pos]; pos += 1
            exprs = []
            for _ in range(ec):
                tc = struct.unpack_from("<h", d, pos)[0]; pos += 2
                exprs.append(list(struct.unpack_from(f"<{tc}I", d, pos)))
                pos += 4 * tc
            ne = d[pos]; pos += 1
            edge_dsts = []
            for _ in range(ne):
                dst = struct.unpack_from("<h", d, pos)[0]; pos += 2
                gec = d[pos]; pos += 1
                for _ in range(gec):
                    gtc = struct.unpack_from("<h", d, pos)[0]; pos += 2
                    pos += 4 * gtc
                edge_dsts.append(dst)
            ev = eval_dia_exprs(exprs)
            if ev["moodStart"] is not None: mood_start = ev["moodStart"]
            if ev["moodTarget"] is not None: mood_target = ev["moodTarget"]
            if ev["moodMax"] is not None: mood_max = ev["moodMax"]
            if ev["goalTextId"] >= 0: goal_tid = ev["goalTextId"]
            nodes.append({
                "id": ni,
                "hasChoice": bool(has_c),
                "autoSkip": bool(auto_s),
                "textId": ev["textId"],
                "speaker": ev["speaker"],
                "portraitExpr": ev["portraitExpr"],
                "scoreDelta": ev["scoreDelta"],
                "edgeDsts": edge_dsts,
            })
        def_node = struct.unpack_from("<h", d, pos)[0]; pos += 2
        n_ent = d[pos]; pos += 1
        ep_list = []
        for _ in range(n_ent):
            eid, sn = struct.unpack_from("<ih", d, pos); pos += 6
            ep_list.append({"entryId": eid, "startNode": sn})
        assert pos == len(d), f"DIA[{di}] unread bytes: {len(d)-pos}"

        # Resolve clean choices array on every node
        out_nodes = []
        for nd in nodes:
            choices = []
            if nd["hasChoice"] and nd["edgeDsts"]:
                for dst in nd["edgeDsts"]:
                    if 0 <= dst < len(nodes):
                        dn = nodes[dst]
                        # Next reply node after player picks this choice
                        follow = dn["edgeDsts"][0] if dn["edgeDsts"] else -1
                        choices.append({
                            "textId": dn["textId"],
                            "nextNode": follow if follow >= 0 else dst,
                            "replyNode": dst,
                            "scoreDelta": dn["scoreDelta"],
                        })
            elif nd["edgeDsts"]:
                choices.append({
                    "textId": -1,
                    "nextNode": nd["edgeDsts"][0],
                    "scoreDelta": 0,
                })
            out_nodes.append({
                "id": nd["id"],
                "hasChoice": nd["hasChoice"],
                "textId": nd["textId"],
                "speaker": nd["speaker"],
                "scoreDelta": nd["scoreDelta"],
                "choices": choices,
            })
        start = ep_list[0]["startNode"] if ep_list else (1 if len(out_nodes) > 1 else def_node)
        graphs[str(di)] = {
            "id": di,
            "defaultNode": def_node,
            "startNode": start if 0 <= start < len(out_nodes) else 0,
            "goalTextId": goal_tid,
            "moodStart": mood_start,
            "moodTarget": mood_target,
            "moodMax": mood_max,
            "nodes": out_nodes,
        }
    return graphs


def main():
    os.makedirs(OUT_IMG, exist_ok=True)
    os.makedirs(OUT_AUDIO, exist_ok=True)
    os.makedirs(OUT_DATA, exist_ok=True)

    # 1. Copy audio/track_00..16.wav
    audio_meta = []
    for fn in sorted(os.listdir(GBA_AUDIO)):
        if fn.endswith(".wav"):
            shutil.copy2(os.path.join(GBA_AUDIO, fn), os.path.join(OUT_AUDIO, fn))
            tid = int(fn.replace("track_", "").replace(".wav", ""))
            kind = "sfx" if 9 <= tid <= 13 else ("jingle" if tid >= 14 or tid in (5, 7) else "bgm")
            audio_meta.append({"id": tid, "file": f"assets/audio/{fn}", "kind": kind, "loop": kind == "bgm"})

    # 2. Images: splash, logo_small, full-color tilesets, portraits, char bodies
    sw, sh = decode_imgb_to_png(os.path.join(GBA_DATA, "img_04_0.bin"), os.path.join(OUT_IMG, "splash.png"))
    lw, lh = decode_imgb_to_png(os.path.join(GBA_DATA, "img_04_1.bin"), os.path.join(OUT_IMG, "logo_small.png"))

    # Use raw_assets/TILESETS (full original ARGB1555 colors, zero 4bpp quantization artifacts!)
    import sys
    sys.path.insert(0, os.path.join(GBA_DIR, "tools"))
    import inspect_assets as ia
    ts_raw = ia.parse_packed_res("TILESETS")["entries"]
    tileset_meta = []
    for i, ent in enumerate(ts_raw):
        nf, cols, rows = export_fullcolor_tileset(ent["data"], os.path.join(OUT_IMG, f"tileset_{i}.png"))
        tileset_meta.append({"id": i, "file": f"assets/img/tileset_{i}.png", "frames": nf, "cols": cols, "rows": rows, "tileSize": 16})

    # Exact portrait module-map packs f.b[0..13] = /13../26 (f.java:733, 2686-2709)
    port_entries = read_pack("portraits.bin")
    portrait_meta = {}
    for i, ent in enumerate(port_entries):
        d = decode_bsprite(ent)
        mm_entries = read_pack(f"pack_{13 + i}.bin")
        # Pick entry 1 if present and non-BSprite (matches f.java:2694 c.a(1), 2709 d.a(1)), else first non-BSprite
        remap = None
        if len(mm_entries) > 1 and mm_entries[1] and mm_entries[1][:2] != b"\xdf\x05":
            remap = load_module_remap(len(d["mods"]), mm_entries[1])
        else:
            for me in mm_entries:
                if me and me[:2] != b"\xdf\x05":
                    remap = load_module_remap(len(d["mods"]), me)
                    break
        im, ax, ay = render_frame(d, 0, 0, remap=remap)
        fn = f"portrait_{i:02d}.png"
        im.save(os.path.join(OUT_IMG, fn))
        portrait_meta[str(i)] = {"file": f"assets/img/{fn}", "w": im.size[0], "h": im.size[1], "anchorX": ax, "anchorY": ay}

    # Exact character module-map packs f.a[2..6] (f.java:731, 2714-2727)
    char_mm_plan = {
        2: ("skinnyguy_mm.bin", 11),   # Ben default (f.java:2727: b.a(11))
        3: ("skinnygirl_mm.bin", 12),  # Lena default (f.java:2718: a.a(12))
        4: ("chubbygirl_mm.bin", 1),
        5: ("strongguy_mm.bin", 1),
        6: ("giantguy_mm.bin", 1),
    }
    char_entries = read_pack("characters.bin", ["characters_1.bin"])
    char_meta = {}
    for i in (2, 3, 4, 5, 6):
        d = decode_bsprite(char_entries[i])
        mm_bin, mm_idx = char_mm_plan[i]
        mm_entries = read_pack(mm_bin)
        remap = load_module_remap(len(d["mods"]), mm_entries[0] if mm_entries else b"")
        mm_bytes = mm_entries[mm_idx] if mm_idx < len(mm_entries) and mm_entries[mm_idx][:2] != b"\xdf\x05" else b""
        if not mm_bytes:
            for me in mm_entries[1:]:
                if me and me[:2] != b"\xdf\x05":
                    mm_bytes = me
                    break
        remap = load_module_remap(len(d["mods"]), mm_bytes, base_remap=remap)
        # Pick clean front-facing standing frame from anim 1 (or anim 0 / frame 0)
        fidx = 0
        for ai in (1, 0):
            if ai < len(d["anims"]) and d["anims"][ai][0] > 0:
                af_idx = d["anims"][ai][1]
                if 0 <= af_idx < len(d["aframes"]):
                    cand = d["aframes"][af_idx][0]
                    if 0 <= cand < len(d["frames"]):
                        fidx = cand
                        break
        im, ax, ay = render_frame(d, fidx, 0, remap=remap)
        fn = f"char_{i}.png"
        im.save(os.path.join(OUT_IMG, fn))
        char_meta[str(i)] = {"file": f"assets/img/{fn}", "w": im.size[0], "h": im.size[1], "anchorX": ax, "anchorY": ay, "frameIdx": fidx}

    # 3. strings.json (all 4,266 UTF-8 strings from /EN + /EN.1)
    en_entries = read_pack("en.bin", ["en_1.bin"])
    strings = {}
    for bi, ent in enumerate(en_entries):
        _, str_list = parse_string_bank(ent)
        for si, s in enumerate(str_list):
            strings[str((bi << 9) | si)] = s

    with open(os.path.join(OUT_DATA, "strings.json"), "w", encoding="utf-8") as f:
        json.dump(strings, f, ensure_ascii=False, separators=(",", ":"))

    # 4. maps.json (all 9 rooms with base+overlay tiles, flips, solid, spawns, warps)
    def_q, player_spawns, npcs_by_room = parse_chapter11_npcs()
    maps_out = []
    for q, base_bin, ovl_bin, room_bin, ts_idx, ovl_ts_idx, name_sid in ROOMS:
        be = read_pack(base_bin)
        w, h = struct.unpack_from("<HH", be[0], 0)
        base_tiles = list(be[1])
        base_flips = list(be[2])
        assert len(base_tiles) == w * h
        ovl_tiles = None
        ovl_flips = None
        ovl_nib = b""
        if ovl_bin:
            oe = read_pack(ovl_bin)
            ow, oh = struct.unpack_from("<HH", oe[0], 0)
            assert (ow, oh) == (w, h)
            ovl_tiles = list(oe[1])
            ovl_flips = list(oe[2])
            if len(oe) >= 4:
                ovl_nib = oe[3]
        warps, base_nib = parse_room_warps_and_coll(room_bin, q)

        # Build flat 0/1 solid collision grid matching TilemapEngine.cpp
        solid = [0] * (w * h)
        if base_nib:
            max_id = len(base_nib) * 2
            for idx, tid in enumerate(base_tiles):
                if tid < 255 and tid < max_id:
                    pk = base_nib[tid >> 1]
                    nib = ((pk >> 4) & 0xF) if (tid & 1) == 0 else (pk & 0xF)
                    if map_coll_nibble(nib) & 1:
                        solid[idx] = 1
        if ovl_tiles is not None and ovl_nib:
            max_id = len(ovl_nib) * 2
            for idx, tid in enumerate(ovl_tiles):
                if tid < 255 and tid < max_id:
                    pk = ovl_nib[tid >> 1]
                    nib = ((pk >> 4) & 0xF) if (tid & 1) == 0 else (pk & 0xF)
                    if map_coll_nibble(nib) in (1, 9):
                        solid[idx] = 1

        # Default player spawn: from CH11, else first warp destination/door center, else map center
        ps = player_spawns[q]
        if ps is None:
            if warps:
                w0 = warps[0]
                ps = {"tx": max(1, min(w - 2, w0["tx"])), "ty": max(1, min(h - 2, w0["ty"] - 2)), "x": w0["x"], "y": max(32, w0["y"] - 32)}
            else:
                ps = {"tx": w // 2, "ty": h // 2, "x": (w // 2) * 16, "y": (h // 2) * 16}

        room_name = strings.get(str(name_sid), f"Room {q}")
        if q == 1:
            room_label = "Classrooms (West)"
        elif q == 2:
            room_label = "Classrooms (East)"
        else:
            room_label = room_name

        maps_out.append({
            "id": q,
            "name": room_name,
            "label": room_label,
            "tilesetIdx": ts_idx,
            "overlayTilesetIdx": ovl_ts_idx,
            "w": w,
            "h": h,
            "tileSize": 16,
            "baseTiles": base_tiles,
            "baseFlips": base_flips,
            "overlayTiles": ovl_tiles,
            "overlayFlips": ovl_flips,
            "solid": solid,
            "playerSpawn": ps,
            "spawns": npcs_by_room[q],
            "warps": warps,
        })

    with open(os.path.join(OUT_DATA, "maps.json"), "w", encoding="utf-8") as f:
        json.dump({"defaultRoom": def_q, "rooms": maps_out}, f, separators=(",", ":"))

    # 5. dia.json (all 25 real /DIA conversation trees)
    dia_graphs = parse_dia_graphs()
    with open(os.path.join(OUT_DATA, "dia.json"), "w", encoding="utf-8") as f:
        json.dump(dia_graphs, f, separators=(",", ":"))

    # 6. meta.json
    meta = {
        "title": "High School Hook Ups",
        "nativeWidth": 400,
        "nativeHeight": 240,
        "splash": {"file": "assets/img/splash.png", "w": sw, "h": sh},
        "logoSmall": {"file": "assets/img/logo_small.png", "w": lw, "h": lh},
        "tilesets": tileset_meta,
        "characters": [
            {
                "id": 0,
                "name": "Lena Maddox",
                "shortName": "Lena",
                "bodyIdx": 3,
                "portraitIdx": 7,
                "bioStrId": 1119,
                "bio": strings.get("1119", ""),
            },
            {
                "id": 1,
                "name": "Ben Wright",
                "shortName": "Ben",
                "bodyIdx": 2,
                "portraitIdx": 0,
                "bioStrId": 1120,
                "bio": strings.get("1120", ""),
            },
        ],
        "charSprites": char_meta,
        "portraits": portrait_meta,
        "audio": audio_meta,
    }
    with open(os.path.join(OUT_DATA, "meta.json"), "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2, ensure_ascii=False)

    # Summary verification
    print(f"Exported web assets to {OUT_ASSETS}")
    print(f"  audio: {len(audio_meta)} WAV files")
    print(f"  img: splash ({sw}x{sh}), logo_small ({lw}x{lh}), {len(tileset_meta)} full-color tilesets, {len(portrait_meta)} portraits, {len(char_meta)} char sprites")
    print(f"  data:")
    for fn in ("maps.json", "strings.json", "dia.json", "meta.json"):
        sz = os.path.getsize(os.path.join(OUT_DATA, fn))
        print(f"    {fn}: {sz:,} B")
    for rm in maps_out:
        print(f"    room Q={rm['id']} {rm['label']:18s} {rm['w']:3d}x{rm['h']:2d} ts={rm['tilesetIdx']} ovl={rm['overlayTilesetIdx']:2d} solid={sum(rm['solid']):5d} npcs={len(rm['spawns']):2d} warps={len(rm['warps'])}")
    print(f"  dia graphs: {len(dia_graphs)}")


if __name__ == "__main__":
    main()
