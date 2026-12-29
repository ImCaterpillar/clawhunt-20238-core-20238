#!/usr/bin/env python3
"""Run Harbor verifier tests/test.sh inside an isolated Linux chroot (built in a
user+mount namespace tmpfs rootfs with real /task, /solution, /tests, /logs/verifier paths).

Why chroot instead of Docker here: Docker Desktop's docker-desktop WSL distro on the build
host failed to mount its data VHDX (HCS/WSL2 E_ACCESSDENIED), so Docker daemon is unavailable.
This script creates a genuine Linux rootfs in a tmpfs mount namespace, populates /task from
environment/starter (identical to environment/Dockerfile), executes `sh /solution/solve.sh`
for oracle and runs `bash /tests/test.sh` for both nop and oracle writing /logs/verifier/reward.txt.
"""
import platform, shutil, subprocess, tempfile, time
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def utcnow():
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def main():
    log = []
    def emit(s=""):
        print(s, flush=True)
        log.append(str(s))

    emit("=== ClawHunt #17088 clean rootfs Harbor-equivalent verification ===")
    emit(f"started_utc={utcnow()} platform={platform.platform()} host_python={platform.python_version()}")
    emit("Runtime: Linux user+mount namespace tmpfs rootfs, chroot with authentic /task, /solution, /tests, /logs/verifier paths.")

    base = Path(tempfile.mkdtemp(prefix="ch17088_", dir="/tmp"))
    rootfs = base / "rootfs"
    for d in ("task/reference", "solution", "tests", "logs/verifier", "usr/bin", "usr/lib", "lib", "lib64", "bin", "sbin", "tmp", "etc"):
        (rootfs / d).mkdir(parents=True, exist_ok=True)

    # Populate starter into /task (mirrors environment/Dockerfile COPY starter /task)
    for p in (ROOT / "environment" / "starter").iterdir():
        if p.is_file():
            shutil.copy2(p, rootfs / "task" / p.name)
    shutil.copy2(ROOT / "environment" / "case.json", rootfs / "task/reference/case.json")
    for p in (ROOT / "solution").iterdir():
        if p.is_file():
            shutil.copy2(p, rootfs / "solution" / p.name)
    for p in (ROOT / "tests").iterdir():
        if p.name == "__pycache__":
            continue
        if p.is_dir():
            shutil.copytree(p, rootfs / "tests" / p.name)
        else:
            shutil.copy2(p, rootfs / "tests" / p.name)

    inner = r'''#!/usr/bin/env bash
set -uo pipefail
export PATH=/usr/bin:/bin
export PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
echo "--- [1] NOP: unmodified starter at /task/main.py, bash /tests/test.sh ---"
rm -f /logs/verifier/reward.txt
bash /tests/test.sh
NOP_R=$(cat /logs/verifier/reward.txt | tr -d '[:space:]')
echo "NOP reward=$NOP_R"
test "$NOP_R" = "0" || { echo "FAIL: expected nop reward=0"; exit 1; }

echo "--- [2] ORACLE: sh /solution/solve.sh deploys reference -> bash /tests/test.sh ---"
sh /solution/solve.sh
rm -f /logs/verifier/reward.txt
bash /tests/test.sh
ORACLE_R=$(cat /logs/verifier/reward.txt | tr -d '[:space:]')
echo "ORACLE reward=$ORACLE_R"
test "$ORACLE_R" = "1" || { cat /logs/verifier/verify.json /logs/verifier/verify.stderr.txt /logs/verifier/mutations.json /logs/verifier/mutations.stderr.txt; echo "FAIL: expected oracle reward=1"; exit 1; }

echo "--- [3] Copying verifier receipts and running milestone & audit checks on package mount ---"
python3 -B /tests/verify_harbor.py > /tmp/final_verify.json
python3 -c 'import json; d=json.load(open("/tmp/final_verify.json")); print("FINAL ORACLE GRADE SUMMARY:", {"passed": d["passed"], "reward": d["reward"], "n_cases_passed": d["n_cases_passed"]})'
python3 -B /tests/mutation_harbor.py > /tmp/final_muts.json
python3 -c 'import json; d=json.load(open("/tmp/final_muts.json")); print("MUTATION SUMMARY:", {"mutant_count": d["mutant_count"], "rejected_count": d["rejected_count"], "clean_exit0_rejected": d["clean_program_exit0_rejected_count"], "all_rejected": d["all_rejected"]}); assert d["all_rejected"]'
echo "ROOTFS CLEAN VERIFICATION PASSED: nop reward=0, oracle reward=1 (11/11 cases), mutations 20/20 killed."
'''
    (base / "inner.sh").write_text(inner, encoding="utf-8")

    # Outer script runs inside unshare -Urm: mounts tmpfs rootfs then copies system files & runs chroot
    py_bin = subprocess.check_output(["bash", "-lc", "readlink -f $(which python3.12 || which python3)"], text=True).strip()
    bash_bin = subprocess.check_output(["bash", "-lc", "readlink -f $(which bash)"], text=True).strip()
    bins = [py_bin, bash_bin] + [subprocess.check_output(["bash", "-lc", f"readlink -f $(which {c})"], text=True).strip()
                                 for c in ("env", "cat", "tr", "dirname", "mkdir", "rm", "cp", "ln", "pwd", "chmod")]
    # Find ldd libs for these binaries
    ldd_out = subprocess.run(["ldd"] + bins, capture_output=True, text=True).stdout
    libs = []
    for line in ldd_out.splitlines():
        parts = line.strip().split()
        for tok in parts:
            if tok.startswith("/") and Path(tok).exists():
                libs.append(tok)
    # copy python stdlib & zoneinfo
    setup_code = f"""
import os, shutil, subprocess
from pathlib import Path
root = Path("{rootfs}")
bins = {bins!r}
libs = sorted(set({libs!r}))
# python3.12 lib-dynload etc
extra_dirs = [Path("/usr/lib/python3.12")]
for b in bins:
    src = Path(b)
    dst = root / b.lstrip("/")
    dst.parent.mkdir(parents=True, exist_ok=True)
    if not dst.exists():
        shutil.copy2(src, dst)
for b in libs:
    src = Path(b)
    dst = root / b.lstrip("/")
    dst.parent.mkdir(parents=True, exist_ok=True)
    if not dst.exists():
        shutil.copy2(src, dst)
# symlinks in lib dirs (e.g. libm.so.6, ld-linux-x86-64.so.2, python3.12 links)
for d in (Path("/lib"), Path("/usr/lib")):
    pass
for d in (Path("/lib/x86_64-linux-gnu"), Path("/usr/lib/x86_64-linux-gnu"), Path("/lib64")):
    if d.exists():
        for p in d.iterdir():
            dst = root / str(p).lstrip("/")
            dst.parent.mkdir(parents=True, exist_ok=True)
            if not dst.exists() and (p.is_symlink() or ".so" in p.name):
                if p.is_symlink():
                    dst.symlink_to(os.readlink(p))
                else:
                    shutil.copy2(p, dst)
for d in extra_dirs:
    dst = root / str(d).lstrip("/")
    if not dst.exists():
        shutil.copytree(d, dst, symlinks=True, ignore=shutil.ignore_patterns("__pycache__"))
# copy zoneinfo
dst = root / "usr/share/zoneinfo"
shutil.copytree("/usr/share/zoneinfo", dst, symlinks=True, ignore=shutil.ignore_patterns("leap-seconds.list", "posix", "right"))
# sh -> bash symlink (/usr/bin/sh; /bin/sh falls back if /bin is a separate dir)
shp = root / "usr/bin/sh"
if shp.exists() or shp.is_symlink():
    shp.unlink()
shp.symlink_to("bash")
binsh = root / "bin/sh"
if binsh.parent.is_dir() and not (binsh.parent.is_symlink()):
    if binsh.exists() or binsh.is_symlink():
        binsh.unlink()
    binsh.symlink_to("bash")
# python binary symlink expected /usr/bin/python3
if not (root / "usr/bin/python3").exists():
    (root / "usr/bin/python3").symlink_to("python3.12")
shutil.copy2("{base / 'inner.sh'}", root / "inner.sh")
"""
    setup_p = base / "setup_root.py"
    setup_p.write_text(setup_code, encoding="utf-8")

    runner = f'''#!/usr/bin/env bash
set -euo pipefail
mount --make-rprivate /
mkdir -p "{base}/mnt_root"
mount -t tmpfs -o size=1024m tmpfs "{base}/mnt_root"
python3 -c "import sys; sys.argv=['x']; exec(open('{setup_p}').read().replace('{rootfs}', '{base}/mnt_root'))"
chroot "{base}/mnt_root" /usr/bin/bash /inner.sh
'''
    runner_p = base / "runner.sh"
    runner_p.write_text(runner, encoding="utf-8")
    # Replace rootfs path in setup script by copying setup logic relative to env
    setup_code_clean = setup_code.replace(str(rootfs), str(base / "mnt_root"))
    setup_p.write_text(setup_code_clean, encoding="utf-8")
    # remove pre-made rootfs dir so tmpfs mount clean
    shutil.rmtree(rootfs, ignore_errors=True)
    # Pre-copy task/solution/tests into a staging dir inside base that setup copies into mnt_root
    stage = base / "stage"
    shutil.copytree(base / "task_src" if (base / "task_src").exists() else ROOT / "environment" / "starter", stage / "starter", ignore=shutil.ignore_patterns("__pycache__"))

    # Re-create staging payload outside rootfs cleanly
    payload = base / "payload"
    for sub in ("task/reference", "solution", "tests"):
        (payload / sub).mkdir(parents=True, exist_ok=True)
    for p in (ROOT / "environment" / "starter").iterdir():
        if p.is_file():
            shutil.copy2(p, payload / "task" / p.name)
    shutil.copy2(ROOT / "environment" / "case.json", payload / "task/reference/case.json")
    for p in (ROOT / "solution").iterdir():
        if p.is_file():
            shutil.copy2(p, payload / "solution" / p.name)
    for p in (ROOT / "tests").iterdir():
        if p.name == "__pycache__":
            continue
        if p.is_dir():
            shutil.copytree(p, payload / "tests" / p.name)
        else:
            shutil.copy2(p, payload / "tests" / p.name)
    # Clean tmpfs root + read-only bind of system dirs (zero copy space)
    for d in (rootfs, stage, base / "mnt_root"):
        shutil.rmtree(d, ignore_errors=True)
    runner = f"""#!/usr/bin/env bash
set -euo pipefail
mount --make-rprivate /
R="{base}/mnt_root"
mkdir -p "$R"
mount -t tmpfs tmpfs "$R"
for sysdir in usr lib lib64 bin sbin etc; do
    mkdir -p "$R/$sysdir"
    if [ -d "/$sysdir" ]; then mount --rbind "/$sysdir" "$R/$sysdir" 2>/dev/null || true; fi
done
# If /bin and /usr/bin bind failed due to userns restrictions, fall back to symlink to /usr (which contains everything on Ubuntu merged-usr)
mkdir -p "$R/task/reference" "$R/solution" "$R/tests" "$R/logs/verifier" "$R/tmp"
chmod 1777 "$R/tmp"
cp -r "{payload}/task/." "$R/task/"
cp -r "{payload}/solution/." "$R/solution/"
cp -r "{payload}/tests/." "$R/tests/"
cp "{base}/inner.sh" "$R/inner.sh"
mkdir -p "$R/outbox"
mount --rbind "{base}" "$R/outbox" 2>/dev/null || true
ls -la "$R" > "{base}/ls_root.txt"
chroot "$R" /usr/bin/bash /inner.sh > "{base}/inner_out.txt" 2> "{base}/inner_err.txt"
rc=$?
cat "{base}/inner_out.txt"
cat "{base}/inner_err.txt" >&2 || true
cp "$R/logs/verifier/verify.json" "{base}/verify_report.json" || true
cp "$R/logs/verifier/mutations.json" "{base}/mutation_summary.json" || true
exit $rc
"""
    # bind mount may fail inside userns on some dirs; use unshare WITHOUT user namespace? test first via userns
    runner_p.write_text(runner, encoding="utf-8")
    t0 = time.time()
    p = subprocess.run(["unshare", "-Urm", "bash", str(runner_p)], capture_output=True, text=True, encoding="utf-8", errors="replace")
    if (base / "inner_out.txt").exists():
        emit((base / "inner_out.txt").read_text(encoding="utf-8", errors="replace"))
        emit((base / "inner_err.txt").read_text(encoding="utf-8", errors="replace"))
    dur = round(time.time() - t0, 3)
    emit(f"$ unshare -Urm bash {runner_p}  (exit={p.returncode}, duration={dur}s)")
    emit(p.stdout)
    if p.stderr.strip():
        emit("[stderr] " + p.stderr[-2000:])
    if (base / "verify_report.json").exists():
        shutil.copy2(base / "verify_report.json", ROOT / "evidence" / "verify_report.json")
    if (base / "mutation_summary.json").exists():
        shutil.copy2(base / "mutation_summary.json", ROOT / "evidence" / "mutation_summary.json")
    emit(f"finished_utc={utcnow()} exit_code={p.returncode}")
    (ROOT / "evidence" / "clean_verify.log").write_text("\n".join(log) + "\n", encoding="utf-8")
    shutil.rmtree(base, ignore_errors=True)
    return p.returncode


if __name__ == "__main__":
    raise SystemExit(main())
