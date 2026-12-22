const SERVER = "https://speed.cloudflare.com";
const TIME = 8000;

const el = (id) => document.getElementById(id);
const btn = el("start");

const calculateMbps = (bytes, ms) => (bytes * 8) / (ms / 1000) / 1_000_000;

function show(mbps) {
    el("speed").textContent = mbps.toFixed(1);
    const progress = Math.min(Math.log10(mbps + 1) / 3, 1);
    el("meter").style.setProperty("--progress", progress);
}

async function measurePing() {
    const times = [];

    for (let i = 0; i <6; i++) {
        const start = performance.now();
        const respond = await fetch(`${SERVER}/__down?bytes=0`, { cache: "no-store" });
        if (!respond.ok) throw new Error(`${respond.status} error`);
        times.push(performance.now() - start);
    }

    times.sort((a, b) => a - b);
    return (times[2] + times[3]) / 2;
}

async function measureDownload() {
    const control = new AbortController();
    const limit = setTimeout(() => control.abort(), TIME);
    const start = performance.now();
    let total = 0;

    async function download() {
        while (!control.signal.aborted) {
            const respond = await fetch(`${SERVER}/__down?bytes=10000000`, {
                cache: "no-store",
                signal: control.signal,
            });
            if (!respond.ok) throw new Error(`${respond.status}`);

            const reader = respond.body.getReader();
            while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                total += value.length;
                show(calculateMbps(total, performance.now() - start));
            }
        }
    }

    try {
        await Promise.all([download(), download(), download(), download()]);
    } catch (error) {
        if (!control.signal.aborted) throw error;
    } finally {
        clearTimeout(limit);
        control.abort();
    }

    if (total === 0) throw new Error("No data received");
    return calculateMbps(total, performance.now() - start);
}

async function measureUpload() {
    const control = new AbortController();
    const limit = setTimeout(() => control.abort(), TIME);
    const start = performance.now();
    let total = 0;
    let result = 0;

    async function send() {
        let size = 250_000;
        while (!control.signal.aborted) {
            const before = performance.now();
            const respond = await fetch(`${SERVER}/__up`, {
                method: "POST",
                body: new Uint8Array(size),
                signal: control.signal,
            });
            if (!respond.ok) throw new Error(`${respond.status} error`);

            total += size;
            result = calculateMbps(total, performance.now() - start);
            show(result);

            if (performance.now() - before < 1000 && size < 4_000_000) size *= 2;
        }
    }

    try {
        await Promise.all([send(), send(), send()]);
    } catch (error) {
        if (!control.signal.aborted) throw error;
    } finally {
        clearTimeout(limit);
        control.abort();
    }

    if (total === 0) throw new Error("No data sent");
    return result;
}

btn.addEventListener("click", async () => {
    btn.disabled = true;
    ["ping", "download", "upload"].forEach((id) => (el(id).textContent = "-"));
    show(0);

    try {
        el("status").textContent = "Measuring ping ...";
        el("ping").textContent = Math.round(await measurePing());

        el("status").textContent = "Testing download...";
        const download = await measureDownload();
        el("download").textContent = download.toFixed(1);
        show(0);

        el("status").textContent = "Testing upload...";
        const upload = await measureUpload();
        el("upload").textContent = upload.toFixed(1);

        show(download);
        el("status").textContent = "Test finished";
    } catch (error) {
        console.error(error);
        show(0);
        el("status").textContent = "The test failed. Check your connection and try again.";
        } finally {
        btn.disabled = false;
        btn.textContent = "Test again";
        }
    })


    