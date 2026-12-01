"""
Protocol / parser regression tests (stdlib only, no external tools, no network).

Run with:

    python -m unittest discover -s tests -v
"""

from __future__ import annotations

import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "server"))

from asmlens import agent, qc_tools, report  # noqa: E402


class ParserTests(unittest.TestCase):
    def test_quast_report(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "report.tsv"
            path.write_text(
                "Assembly\tasm\n"
                "# contigs\t210\n"
                "Total length\t15,600,000,000\n"
                "N50\t41200000\n"
                "L50\t28\n"
                "GC (%)\t46.2\n"
                "Genome fraction (%)\t98.31\n"
                "# misassemblies\t12\n",
                encoding="utf-8",
            )
            metrics = qc_tools.parse_quast_report(path)
        self.assertEqual(metrics["contigs"], 210)
        self.assertEqual(metrics["total_bp"], 15600000000)
        self.assertEqual(metrics["n50"], 41200000)
        self.assertEqual(metrics["gc_pct"], 46.2)
        self.assertEqual(metrics["misassemblies"], 12)

    def test_busco_summary(self) -> None:
        text = (
            "# BUSCO version is: 5.7.1\n"
            "# The lineage dataset is: embryophyta_odb10 (Creation date: 2024-01-08)\n"
            "# BUSCO was run in mode: genome\n\n"
            "\tC:98.7%[S:97.5%,D:1.2%],F:0.2%,M:1.1%,n:1614\n\n"
            "\t1593\tComplete BUSCOs (C)\n"
        )
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "short_summary.specific.embryophyta_odb10.asm.txt"
            path.write_text(text, encoding="utf-8")
            metrics = qc_tools.parse_busco_summary(path)
        self.assertEqual(metrics["complete"], 98.7)
        self.assertEqual(metrics["single"], 97.5)
        self.assertEqual(metrics["duplicated"], 1.2)
        self.assertEqual(metrics["missing"], 1.1)
        self.assertEqual(metrics["n"], 1614)
        self.assertEqual(metrics["lineage"], "embryophyta_odb10")

    def test_merqury_real_formats(self) -> None:
        """Merqury `.qv` has 5 columns; the QV is column 4, not column 2."""
        with tempfile.TemporaryDirectory() as tmp:
            work = Path(tmp)
            (work / "asmlens.qv").write_text(
                "final_genome\t14019\t137054558\t53.1237\t4.87108e-06\n", encoding="utf-8"
            )
            (work / "asmlens.completeness.stats").write_text(
                "final_genome\tall\t107683784\t111350387\t96.7071\n", encoding="utf-8"
            )
            metrics = qc_tools.parse_merqury(work, "asmlens")
        self.assertEqual(metrics["qv"], 53.12)
        self.assertEqual(metrics["kmer_completeness"], 96.71)
        self.assertEqual(metrics["kmer_found"], 107683784)
        self.assertEqual(metrics["kmer_total"], 111350387)

    def test_merqury(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            work = Path(tmp)
            (work / "asmlens.qv").write_text("42.61\n", encoding="utf-8")
            (work / "asmlens.completeness.stats").write_text(
                "asm.fa\t12000000000\t12100000000\t99.17\n", encoding="utf-8"
            )
            metrics = qc_tools.parse_merqury(work, "asmlens")
        self.assertEqual(metrics["qv"], 42.61)
        self.assertEqual(metrics["kmer_completeness"], 99.17)

    def test_telo_info(self) -> None:
        text = (
            "# Telomere repeat monomer: TTTAGGG\n"
            "# Both telomere found: 1\n"
            "# Only one telomere found: 0\n"
            "# No telomere found: 0\n"
            "# Chrid\tchrlen\tstatus\tleftnum\tleftdirection\trightnum\trightdirection\n"
            "Chr01\t1000000\tboth\t100\t+\t80\t+\n"
        )
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "asm.telo.info"
            path.write_text(text, encoding="utf-8")
            rows, metrics = qc_tools.parse_telo_info(path)
        self.assertEqual(metrics["monomer"], "TTTAGGG")
        self.assertEqual(metrics["both"], 1)
        self.assertEqual(len(rows), 2)  # left + right
        left = [r for r in rows if r[1] == 0][0]
        self.assertEqual(left[2], 100 * 7)  # 100 copies x 7 bp
        right = [r for r in rows if r[2] == 1000000][0]
        self.assertEqual(right[1], 1000000 - 80 * 7)

    def test_centromere_candidates(self) -> None:
        text = (
            "# Chr\tstart\tend\tlength\tTRlength\tTRcoverage\n"
            "#\tsubTR\tperiod\tsubTRlength\tsubTRcoverage\tpattern\n"
            "Chr01\t12000000\t13500000\t1500001\t1200000\t80.0%\n"
            "\tTR_00001\t150\t1200000\t80.0%\tACGT\n"
            "Chr01\t5000000\t5200000\t200001\t100000\t50.0%\n"
        )
        with tempfile.TemporaryDirectory() as tmp:
            cand = Path(tmp) / "Candidates"
            cand.mkdir()
            (cand / "asmlens_cen.Chr01.candidate").write_text(text, encoding="utf-8")
            rows, metrics = qc_tools.parse_centromere_candidates(cand)
        self.assertEqual(metrics["candidates_total"], 2)
        self.assertEqual(metrics["picked"], 1)
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0][1], 12000000 - 1)  # 1-based -> 0-based
        self.assertEqual(rows[0][2], 13500000)

    def test_te_gff3(self) -> None:
        gff = (
            "##gff-version 3\n"
            "Chr01\tEDTA\tLTR/Gypsy\t1\t60000\t.\t+\t.\tClassification=LTR/Gypsy\n"
            "Chr01\tEDTA\tDNA/hAT\t80000\t120000\t.\t-\t.\tClassification=DNA/hAT\n"
        )
        with tempfile.TemporaryDirectory() as tmp:
            gff_path = Path(tmp) / "asm.mod.EDTA.TEanno.gff3"
            gff_path.write_text(gff, encoding="utf-8")
            bg = Path(tmp) / "te.bedgraph"
            metrics = qc_tools.summarize_te_gff3(gff_path, bg, window=100000, genome_bp=200000)
            lines = bg.read_text(encoding="utf-8").strip().splitlines()
        self.assertEqual(metrics["te_features"], 2)
        # GFF3 is 1-based inclusive: 1..60000 = 60000 bp, 80000..120000 = 40001 bp
        self.assertEqual(metrics["te_bp"], 100001)
        self.assertEqual(metrics["te_pct"], 50.0)
        self.assertEqual(len(lines), 2)
        # window 1: 60000 (feature 1) + 20001 (feature 2 tail) / 100000
        self.assertAlmostEqual(float(lines[0].split("\t")[3]), 0.8, places=3)

    def test_script_cmd_uses_env_local_interpreter(self) -> None:
        """`#!/usr/bin/env python` scripts must run with their sibling interpreter."""
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            shell = root / "tool.sh"
            shell.write_text("#!/bin/bash\necho hi\n", encoding="utf-8")
            self.assertEqual(qc_tools.script_cmd(str(shell)), [str(shell)])

            absolute = root / "abs.py"
            absolute.write_text("#!/opt/envs/x/bin/python\nprint(1)\n", encoding="utf-8")
            self.assertEqual(qc_tools.script_cmd(str(absolute)), [str(absolute)])

            envpy = root / "quast.py"
            envpy.write_text("#!/usr/bin/env python\nprint(1)\n", encoding="utf-8")
            sibling = root / "python"
            sibling.write_text("", encoding="utf-8")
            self.assertEqual(qc_tools.script_cmd(str(envpy)), [str(sibling), str(envpy)])

    def test_merqury_home_resolution(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            prefix = Path(tmp) / "env"
            (prefix / "bin").mkdir(parents=True)
            (prefix / "share" / "merqury" / "util").mkdir(parents=True)
            (prefix / "share" / "merqury" / "util" / "util.sh").write_text("", encoding="utf-8")
            exe = prefix / "bin" / "merqury.sh"
            exe.write_text("#!/usr/bin/env bash\n", encoding="utf-8")
            self.assertEqual(qc_tools.merqury_home(str(exe)), prefix / "share" / "merqury")

    def test_coords_to_intervals_headerless(self) -> None:
        """MUMmer show-coords -THrd output (11 fields, direction columns) must parse."""
        from asmlens.align_genomes import coords_to_intervals

        forward = (
            "459\t274690\t1\t274196\t274232\t274196\t99.95\t1\t1"
            "\tChr1\tfilled_Chr1_RagTag\n"
        )
        reverse = (
            "5000\t1000\t900\t400\t4001\t501\t99.9\t1\t-1\tChr2\tChr2_RagTag\n"
        )
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "sample.coords"
            path.write_text(forward + reverse, encoding="utf-8")
            hits = coords_to_intervals(path)
        self.assertEqual(len(hits), 2)
        hit = hits[0]
        self.assertEqual(hit["r_chrom"], "Chr1")
        self.assertEqual(hit["q_chrom"], "filled_Chr1_RagTag")
        self.assertEqual((hit["r_start"], hit["r_end"]), (458, 274690))
        self.assertEqual((hit["q_start"], hit["q_end"]), (0, 274196))
        self.assertEqual(hit["strand"], "+")
        self.assertEqual(hits[1]["strand"], "-")
        self.assertEqual(hits[1]["r_chrom"], "Chr2")

    def test_syri_name_normalization(self) -> None:
        from asmlens import syri_hooks as sh

        self.assertEqual(sh._norm_chrom("filled_Chr4_RagTag"), "Chr4")
        self.assertEqual(sh._norm_chrom("chr2"), "Chr2")
        self.assertIsNone(sh._norm_chrom("scaffold_1"))

        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            ref = root / "ref.fa"
            ref.write_text(">Chr1\nAAAA\n>Chr2\nCCCC\n>ChrM\nGG\n", encoding="utf-8")
            qry = root / "qry.fa"
            qry.write_text(
                ">filled_Chr1_RagTag\nAAAA\n>Chr2_RagTag\nCCCC\n", encoding="utf-8"
            )
            coords = root / "c.coords"
            coords.write_text(
                "1\t4\t1\t4\t4\t4\t100\t1\t1\tChr1\tfilled_Chr1_RagTag\n"
                "1\t4\t1\t4\t4\t4\t100\t1\t1\tChr2\tChr2_RagTag\n"
                "1\t4\t1\t4\t4\t4\t100\t1\t1\tChrM\tChr2_RagTag\n",
                encoding="utf-8",
            )
            delta = root / "d.delta"
            delta.write_text(
                "/ref /qry\nNUCMER\n>Chr1 filled_Chr1_RagTag 4 4\n1 4 1 4 0 0\n"
                ">ChrM Chr2_RagTag 4 4\n1 4 1 4 0 0\n",
                encoding="utf-8",
            )
            ref2, qry2, coords2, delta2, back = sh._normalize_syri_inputs(
                ref, qry, coords, delta, root / "in"
            )
            self.assertEqual(
                back, {"Chr1": "filled_Chr1_RagTag", "Chr2": "Chr2_RagTag"}
            )
            self.assertIn(">Chr1", qry2.read_text(encoding="utf-8"))
            self.assertNotIn("ChrM", ref2.read_text(encoding="utf-8"))
            coords_text = coords2.read_text(encoding="utf-8")
            self.assertIn("Chr1\tChr1", coords_text)
            self.assertEqual(len(coords_text.strip().splitlines()), 2)
            self.assertNotIn("ChrM", coords_text)
            delta_text = delta2.read_text(encoding="utf-8")
            self.assertIn(">Chr1 Chr1 4 4", delta_text)
            self.assertNotIn("ChrM", delta_text)

    def test_syri_ingest_uses_type_column(self) -> None:
        """SyRI's ID columns (SYN1, SYNAL1) must not become track/problem types."""
        from asmlens import syri_hooks as sh

        rows = (
            "Chr1\t1\t100\t.\t.\tChr1\t1\t100\tSYN1\tSYN1\tSYN\t-\n"
            "Chr1\t101\t200\t.\t.\tChr1\t101\t200\tSYNAL1\tSYN1\tSYNAL\t-\n"
            "Chr1\t400\t500\t.\t.\tChr1\t400\t500\tINV1\tINV1\tINV\t-\n"
            "Chr1\t600\t700\t.\t.\tChr1\t600\t700\tTRANS1\tTRANS1\tTRANS\t-\n"
        )
        with tempfile.TemporaryDirectory() as tmp:
            syri_dir = Path(tmp) / "syri"
            (syri_dir).mkdir()
            (syri_dir / "syri.out").write_text(rows, encoding="utf-8")
            tracks = Path(tmp) / "tracks"
            metas, probs = sh.ingest_syri_out(syri_dir, tracks, genome="query")
            bed_exists = (tracks / "syri_inv_query.bed").is_file()
        ids = sorted(m["id"] for m in metas)
        self.assertEqual(ids, ["syri_inv_query", "syri_syn_query", "syri_trans_query"])
        self.assertEqual(sorted(p["type"] for p in probs), ["SYRI_INV", "SYRI_TRANS"])
        self.assertTrue(bed_exists)

    def test_compute_chrom_pairs(self) -> None:
        from asmlens.pipeline import compute_chrom_pairs

        hits = [
            {"q_chrom": "filled_Chr1_RagTag", "r_chrom": "Chr1", "alen": 1000},
            {"q_chrom": "filled_Chr1_RagTag", "r_chrom": "Chr1", "alen": 500},
            {"q_chrom": "filled_Chr1_RagTag", "r_chrom": "Chr2", "alen": 100},
            {"q_chrom": "Chr2_RagTag", "r_chrom": "Chr2", "alen": 900},
            # organelle noise must not create a pair
            {"q_chrom": "filled_Chr2_RagTag", "r_chrom": "ChrM", "alen": 100000},
        ]
        pairs = compute_chrom_pairs(hits)
        self.assertEqual(pairs["query_to_ref"]["filled_Chr1_RagTag"], "Chr1")
        self.assertEqual(pairs["query_to_ref"]["Chr2_RagTag"], "Chr2")
        self.assertEqual(pairs["ref_to_query"]["Chr1"], "filled_Chr1_RagTag")
        self.assertEqual(pairs["ref_to_query"]["Chr2"], "Chr2_RagTag")
        self.assertNotIn("ChrM", pairs["ref_to_query"])

    def test_readpack_query(self) -> None:
        from asmlens import readpack

        self.assertEqual(readpack._ref_span("10M2D5M"), 17)
        self.assertEqual(readpack._ref_span("5M100N5M"), 110)

        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            rec = readpack.RECORD
            rows = [
                (100, 200, 60, 0, 0, 100),
                (150, 260, 60, 1, 0, 110),
                (400, 700, 55, 0, 0, 300),
            ]
            (root / "query.hifi.Chr1.bin").write_bytes(b"".join(rec.pack(*r) for r in rows))
            manifest = {"files": [{
                "genome": "query", "read_type": "hifi", "chrom": "Chr1",
                "count": 3, "max_len": 300, "file": "reads/query.hifi.Chr1.bin",
            }]}
            hits = readpack.query_reads(root, manifest, genome="query", read_type="hifi",
                                       chrom="Chr1", start=0, end=500)
            self.assertEqual([h["s"] for h in hits], [100, 150, 400])
            # a long read starting far left must still be found
            hits2 = readpack.query_reads(root, manifest, genome="query", read_type="hifi",
                                         chrom="Chr1", start=420, end=450)
            self.assertEqual([h["s"] for h in hits2], [400])
            self.assertTrue(hits2[0]["r"] == 0 and hits2[0]["l"] == 300)

    def test_paf_to_coords(self) -> None:
        from asmlens.align_genomes import paf_to_coords

        paf_rows = (
            "q1\t20000\t0\t5000\t+\tr1\t20000\t100\t5100\t4800\t5000\t60\n"
            "q1\t20000\t6000\t9000\t-\tr1\t20000\t10000\t13000\t2900\t3000\t60\n"
            "q1\t20000\t0\t10\t+\tr1\t20000\t0\t10\t8\t10\t60\n"
        )
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            paf = root / "x.paf"
            paf.write_text(paf_rows, encoding="utf-8")
            coords = paf_to_coords(paf, root / "x.coords", min_identity=80)
            rows = [r.split("\t") for r in coords.read_text(encoding="utf-8").splitlines()]
        # the 10 bp hit is filtered by the default 1 kb min length
        self.assertEqual(len(rows), 2)
        fwd = rows[0]
        self.assertEqual(fwd[0:4], ["101", "5100", "1", "5000"])
        self.assertEqual(fwd[7:9], ["1", "1"])
        self.assertEqual(fwd[10], "q1")
        rev = rows[1]
        self.assertEqual(rev[0:4], ["13000", "10001", "9000", "6001"])
        self.assertEqual(rev[7:9], ["1", "-1"])

    def test_pick_bedgraph_level(self) -> None:
        try:
            from asmlens.api import pick_bedgraph_level
        except ModuleNotFoundError as exc:  # fastapi is a runtime dep of the app
            self.skipTest(f"api deps unavailable: {exc}")

        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "fine.bedgraph").write_text("", encoding="utf-8")
            (root / "coarse.bedgraph").write_text("", encoding="utf-8")
            meta = {"levels": [
                {"level": 1000, "file": "fine.bedgraph"},
                {"level": 1_000_000, "file": "coarse.bedgraph"},
            ]}
            self.assertEqual(pick_bedgraph_level(root, meta, 500_000).name, "fine.bedgraph")
            self.assertEqual(pick_bedgraph_level(root, meta, 50_000_000).name, "coarse.bedgraph")
            self.assertIsNone(pick_bedgraph_level(root, {}, 1000))

    def test_binpack_roundtrip(self) -> None:
        from asmlens import binpack

        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            tracks = root / "tracks"
            tracks.mkdir()
            bg = tracks / "c.bedgraph"
            bg.write_text(
                "chr1\t0\t1000\t10\nchr1\t1000\t2000\t20\nchr1\t2000\t3000\t30\n",
                encoding="utf-8",
            )
            index = binpack.write_bins(
                bg, root / "bins", "c", {"chr1": 3000}, levels=(1000,), base_level=1000
            )
            self.assertIn("1000", index["levels"])
            res = binpack.query_bins(root / "bins" / "c.json", chrom="chr1", start=0, end=3000)
            self.assertEqual(res["values"], [10, 20, 30])
            mid = binpack.query_bins(root / "bins" / "c.json", chrom="chr1", start=1500, end=2500)
            self.assertEqual(mid["values"], [20, 30])
            self.assertEqual(mid["start"], 1000)
            # coarser level averages the three 1 kb bins into one 10 kb bin
            binpack.write_bins(
                bg, root / "bins", "c", {"chr1": 3000}, levels=(10_000,), base_level=1000
            )
            idx = json.loads((root / "bins" / "c.json").read_text(encoding="utf-8"))
            coarse = binpack.query_bins(
                root / "bins" / "c.json", chrom="chr1", start=0, end=3000, level=10_000
            )
            self.assertEqual(coarse["values"], [20])
            self.assertEqual(binpack.pick_level(idx, 50_000_000), 10_000)

    def test_inspector_ingest_and_compare(self) -> None:
        from asmlens.inspector_ingest import ingest_inspector

        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            src = root / "insp"
            src.mkdir()
            (src / "misassembly.bed").write_text(
                "Chr1\t100\t500\nChr1\t1000\t1500\n", encoding="utf-8"
            )
            (src / "haplotype_switch.tsv").write_text(
                "Chr1\t2000\t2600\tswitch\n", encoding="utf-8"
            )
            tracks = root / "tracks"
            tracks.mkdir()
            craq = root / "craq_cse.bed"
            craq.write_text("Chr1\t100\t400\n", encoding="utf-8")
            summary = ingest_inspector(
                src, tracks, root / "problems.tsv", root, craq_tracks={"cse": craq}
            )
            self.assertEqual(summary["status"], "ok")
            self.assertEqual(summary["types"], {"misassembly": 2, "switch": 1})
            row = next(
                r for r in summary["comparison"]
                if r["craq"] == "CSE" and r["inspector"] == "misassembly"
            )
            self.assertEqual(row["overlap_bp"], 300)
            self.assertTrue((root / "comparison_craq_inspector.tsv").is_file())
            self.assertTrue((tracks / "inspector_misassembly.bed").is_file())

    def test_contiguity_from_sizes(self) -> None:
        stats = qc_tools.contiguity_from_sizes({"a": 100, "b": 50, "c": 50})
        self.assertEqual(stats["contigs"], 3)
        self.assertEqual(stats["total_bp"], 200)
        self.assertEqual(stats["n50"], 100)
        self.assertEqual(stats["l50"], 1)
        self.assertAlmostEqual(stats["auN"], (10000 + 2500 + 2500) / 200)


class AgentProtocolTests(unittest.TestCase):
    def _fasta(self, root: Path, name: str = "asm.fa") -> Path:
        path = root / name
        path.write_text(">chr1\nACGT\n", encoding="utf-8")
        return path

    def test_validate_reports_missing_inputs(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            result = agent.validate_spec(
                {"query": str(Path(tmp) / "nope.fa"), "out": str(Path(tmp) / "out")}
            )
        self.assertFalse(result["ok"])
        fields = {issue["field"] for issue in result["issues"]}
        self.assertIn("query", fields)
        self.assertIn("reads/bam", fields)

    def test_validate_flow(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            spec = {
                "query": str(self._fasta(root)),
                "ref": str(self._fasta(root, "ref.fa")),
                "reads": {"hifi": [str(self._fasta(root, "hifi.fq.gz"))]},
                "out": str(root / "out"),
                "threads": 4,
                "skip": "quast,busco,merqury,craq,centromere,telomere",
            }
            result = agent.validate_spec(spec)
            self.assertIn("synteny", result["plan"]["groups"])
            self.assertIn("syri", result["plan"]["enabled_steps"])
            self.assertNotIn("merqury", result["plan"]["enabled_steps"])
            self.assertEqual(result["warnings"], [])

    def test_empty_bam_dict_is_not_mistaken_for_a_list(self) -> None:
        """`"bam": {"query": [], "ref": []}` must not yield paths named "query"/"ref"."""
        spec = agent.normalize_spec(
            {
                "query": "asm.fa",
                "reads": {"hifi": "reads.fq.gz"},
                "bam": {"query": [], "ref": []},
                "out": "out1",
            }
        )
        self.assertEqual(spec["bam"]["query"], [])
        self.assertEqual(spec["bam"]["ref"], [])

    def test_absolutize(self) -> None:
        spec = agent.normalize_spec(
            {"query": "asm.fa", "reads": {"hifi": "reads.fq.gz"}, "out": "out1"}
        )
        absolute = agent._absolutize(spec)
        self.assertTrue(Path(absolute["query"]).is_absolute())
        self.assertTrue(Path(absolute["reads"]["hifi"][0]).is_absolute())
        self.assertTrue(Path(absolute["out"]).is_absolute())

    def test_scan_finds_and_dedupes(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp) / "data"
            (root / "CRAQ" / "runAQI_out" / "locER_out").mkdir(parents=True)
            (root / "CRAQ" / "runAQI_out" / "locER_out" / "out_final.CRE.bed").write_text(
                "chr1\t0\t10\n", encoding="utf-8"
            )
            (root / "asm.fa").write_text(">c\nA\n", encoding="utf-8")
            (root / "hifi.fq.gz").write_bytes(b"x")
            (root / "asm.bam").write_bytes(b"x")
            (root / "asm.bam.bai").write_bytes(b"x")
            (root / "old").mkdir()
            (root / "old" / "project.json").write_text('{"name": "old"}', encoding="utf-8")
            result = agent.scan([str(root)], depth=4)
        counts = result["counts"]
        self.assertEqual(counts["fasta"], 1)
        self.assertEqual(counts["reads"], 1)
        self.assertEqual(counts["bam"], 1)
        self.assertEqual(counts["projects"], 1)
        # CRAQ parent + runAQI_out both match -> only the deepest is kept
        self.assertEqual(counts["craq_dirs"], 1)
        self.assertTrue(result["data"]["craq_dirs"][0]["path"].endswith("runAQI_out"))
        self.assertTrue(result["data"]["bam"][0]["indexed"])

    def test_plan_without_samtools_is_blocked(self) -> None:
        """On a host without samtools, coverage must be a hard issue, not 'will skip'."""
        if qc_tools.tool_path("coverage"):
            self.skipTest("samtools is installed on this host")
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            spec = root / "spec.json"
            spec.write_text(
                json.dumps(
                    {
                        "query": str(self._fasta(root)),
                        "reads": {"hifi": [str(self._fasta(root, "r.fq.gz"))]},
                        "out": str(root / "out"),
                    }
                ),
                encoding="utf-8",
            )
            result = agent.plan(str(spec))
        self.assertFalse(result["ok"])
        messages = " ".join(issue["message"] for issue in result["issues"])
        self.assertIn("samtools", messages)

    def test_status_missing_job(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            result = agent.status(str(Path(tmp) / "nope"))
        self.assertFalse(result["ok"])
        self.assertIn("agent_job.json", result["error"])

    def test_background_child_is_not_blocked_by_its_own_placeholder(self) -> None:
        job = {"state": "running"}
        os.environ.pop("ASMLENS_JOB_CHILD", None)
        self.assertTrue(agent._is_foreign_running_job(job))
        os.environ["ASMLENS_JOB_CHILD"] = "1"
        try:
            self.assertFalse(agent._is_foreign_running_job(job))
        finally:
            os.environ.pop("ASMLENS_JOB_CHILD", None)
        self.assertFalse(agent._is_foreign_running_job({"state": "done"}))
        self.assertFalse(agent._is_foreign_running_job(None))

    def test_reads_only_schedules_craq(self) -> None:
        """CRAQ takes the BAM the pipeline builds from reads, so reads suffice."""
        enabled = qc_tools.resolve_steps(
            ["error"], "", has_reference=False, has_reads=True, have_bam=False
        )
        self.assertTrue(enabled["craq"])
        disabled = qc_tools.resolve_steps(
            ["error"], "", has_reference=False, has_reads=False, have_bam=False
        )
        self.assertFalse(disabled["craq"])

    def test_cli_stdout_is_utf8_json(self) -> None:
        """A zh-CN Windows pipe must still receive decodable UTF-8 JSON."""
        repo = Path(__file__).resolve().parents[1]
        with tempfile.TemporaryDirectory() as tmp:
            spec = Path(tmp) / "bad.json"
            spec.write_text(
                json.dumps({"query": str(Path(tmp) / "nope.fa"), "out": str(Path(tmp) / "o")}),
                encoding="utf-8",
            )
            env = {k: v for k, v in os.environ.items() if k != "PYTHONIOENCODING"}
            env["PYTHONPATH"] = str(repo / "server")
            proc = subprocess.run(
                [sys.executable, "-m", "asmlens", "agent", "plan", "--spec", str(spec)],
                cwd=str(repo), env=env, capture_output=True,
            )
        text = proc.stdout.decode("utf-8")  # must not raise
        payload = json.loads(text)
        self.assertFalse(payload["ok"])
        self.assertIn("文件不存在", text)
        self.assertEqual(proc.returncode, 2)

    def test_describe_shape(self) -> None:
        info = agent.describe(with_versions=False)
        self.assertTrue(info["ok"])
        self.assertEqual(info["protocol"]["spec_version"], agent.SPEC_VERSION)
        for command in ("describe", "scan", "plan", "run", "status", "bundle"):
            self.assertIn(command, info["commands"])
        self.assertEqual(len(info["steps"]), len(qc_tools.STEP_GROUP))
        self.assertIn("guards", info)

    def test_ssh_check_never_reads_private_key(self) -> None:
        info = agent.ssh_check()
        self.assertTrue(info["ok"])
        blob = json.dumps(info, ensure_ascii=False)
        self.assertNotIn("PRIVATE KEY", blob)
        self.assertNotIn("private_key", blob)
        for line in info["how_to_setup"]:
            self.assertNotIn("BEGIN OPENSSH PRIVATE KEY", line)


class ReportTests(unittest.TestCase):
    def _project(self, root: Path) -> Path:
        project = root / "project"
        project.mkdir()
        (project / "chrom.sizes").write_text("Chr01\t1000000\nChr02\t800000\n", encoding="utf-8")
        (project / "ref.chrom.sizes").write_text("Chr01\t1000000\n", encoding="utf-8")
        (project / "problems.tsv").write_text(
            "chrom\tstart\tend\tlength\ttype\tlabel\n"
            "Chr01\t1001\t1500\t500\tZERO_COV\tZERO_COV:Chr01:1001-1500\n"
            "Chr01\t2500\t3500\t1001\tCRE\tCRE:Chr01:2500-3500\n",
            encoding="utf-8",
        )
        (project / "query_lowcov_map_to_ref.tsv").write_text(
            "region_id\tchrom\tstart\tend\tlength\tstatus\n"
            "1\tChr01\t1001\t1500\t500\tboth_lowcov\n"
            "2\tChr01\t2500\t3500\t1001\tmapped_not_lowcov\n",
            encoding="utf-8",
        )
        (project / "project.json").write_text(
            json.dumps(
                {
                    "name": "demo",
                    "version": "1.0.0",
                    "chrom_sizes": "chrom.sizes",
                    "ref_chrom_sizes": "ref.chrom.sizes",
                    "problems_file": "problems.tsv",
                    "tracks": [],
                    "tables": {"query_lowcov_map_to_ref": "query_lowcov_map_to_ref.tsv"},
                }
            ),
            encoding="utf-8",
        )
        (project / "qc.json").write_text(
            json.dumps(
                {
                    "schema": 1,
                    "steps": [
                        {"name": "coverage", "group": "coverage", "status": "ok"},
                        {"name": "busco", "group": "completeness", "status": "ok",
                         "version": "BUSCO 5.7.1"},
                        {"name": "merqury", "group": "accuracy", "status": "ok"},
                        {"name": "syri", "group": "synteny", "status": "ok"},
                        {"name": "craq", "group": "error", "status": "ok"},
                        {"name": "repeat", "group": "repeat", "status": "skipped"},
                    ],
                    "contiguity": {"source": "quast", "n50": 900000, "l50": 1,
                                   "contigs": 2, "total_bp": 1800000, "gaps": 0},
                    "completeness": {"busco": {"complete": 98.7, "single": 97.5,
                                                "duplicated": 1.2, "fragmented": 0.2,
                                                "missing": 1.1, "n": 1614,
                                                "lineage": "embryophyta_odb10"}},
                    "accuracy": {"qv": 42.6, "kmer_completeness": 99.1, "k": 21},
                    "synteny": {"syri": {"inv": 3, "trans": 1}},
                    "assembly_errors": {"craq": {"cre": 2, "cse": 0}},
                    "telomere": {"ends": 4, "chromosomes": 2},
                    "centromere": {"candidates_total": 2, "picked": 2},
                }
            ),
            encoding="utf-8",
        )
        (project / "bundle.json").write_text(
            json.dumps({"threads": 8, "params": {"min_length": 500, "low_max_depth": 5}}),
            encoding="utf-8",
        )
        return project

    def test_tables_and_methods(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            project = self._project(Path(tmp))
            ctx = report.collect(project)
            tables = report.build_tables(ctx)
            ids = [t["id"] for t in tables]
            self.assertIn("table1_assembly", ids)
            self.assertIn("table4_syri", ids)
            self.assertIn("table5_craq", ids)
            self.assertIn("table6_tools", ids)
            zh = report.methods_text(ctx, "zh")
            en = report.methods_text(ctx, "en")
            self.assertIn("BUSCO", zh)
            self.assertIn("500 bp", zh)
            self.assertIn("samtools depth -a", en)
            # repeat was skipped -> its tool must not be claimed
            self.assertNotIn("EDTA", zh)

    def test_generate_writes_files(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            project = self._project(Path(tmp))
            out = Path(tmp) / "rep"
            info = report.generate(project, out, langs=("zh", "en"), docx=False)
            self.assertTrue(info["ok"])
            for name in ("report.md", "report.html", "methods_zh.txt", "methods_en.txt"):
                self.assertTrue((out / name).is_file(), name)
            html = (out / "report.html").read_text(encoding="utf-8")
            self.assertIn("<table>", html)
            csvs = sorted((out / "tables").glob("*.csv"))
            self.assertTrue(csvs)
            self.assertTrue(csvs[0].read_bytes().startswith(b"\xef\xbb\xbf"))
            md = (out / "report.md").read_text(encoding="utf-8")
            self.assertIn("组装", md)


if __name__ == "__main__":
    unittest.main(verbosity=2)
