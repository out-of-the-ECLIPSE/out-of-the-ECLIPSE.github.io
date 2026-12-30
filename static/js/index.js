"use strict";

const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const pointerWithHover = matchMedia("(hover: hover) and (pointer: fine)");
document.documentElement.classList.add("enhanced");

function loadVideo(video) {
    if (!video.hasAttribute("src") && video.dataset.src) video.src = video.dataset.src;
}

function seekVideo(video, time) {
    const end = Number.isFinite(video.duration) ? video.duration - 0.02 : time;
    video.currentTime = Math.max(0, Math.min(time, end));
}

function showError(status) {
    if (status) status.textContent = "Playback was interrupted. Press Play to retry.";
}

function setPlaybackButton(button, playing) {
    const action = playing ? "Pause" : "Play";
    if (button.classList.contains("playback-toggle")) {
        button.setAttribute("aria-label", action);
        button.title = action;
        button.toggleAttribute("data-playing", playing);
    } else {
        button.textContent = action;
    }
}

function synchronize(group) {
    const videos = Array.from(group.querySelectorAll("video"));
    const leader = videos[0];
    const playButton = group.querySelector("[data-play]");
    const slider = group.querySelector("input[type=range]");
    const counter = group.querySelector(".frame-counter");
    const status = group.querySelector(".local-status");
    let playing = false;
    let request = 0;
    let animation = 0;
    let auto = group.dataset.sync === "hero" && !reducedMotion.matches;

    videos.forEach(video => video.removeAttribute("controls"));

    function update() {
        const t = leader.currentTime;
        const frame = Math.min(39, Math.floor(t * 10 + 0.001));
        if (counter) counter.textContent = String(frame + 1) + " / 40";
        if (slider && slider !== document.activeElement) slider.value = frame;
        if (playing) {
            for (const video of videos.slice(1)) {
                if (video.readyState >= 2 && !video.seeking && Math.abs(video.currentTime - t) > 0.14) {
                    seekVideo(video, t);
                }
            }
            animation = requestAnimationFrame(update);
        }
    }

    function pause() {
        request += 1;
        playing = false;
        cancelAnimationFrame(animation);
        videos.forEach(video => video.pause());
        setPlaybackButton(playButton, false);
        update();
    }

    async function play() {
        const currentRequest = ++request;
        const time = leader.currentTime;
        if (status) status.textContent = "";
        videos.forEach(video => {
            loadVideo(video);
            if (Math.abs(video.currentTime - time) > 0.02) seekVideo(video, time);
        });
        playing = true;
        setPlaybackButton(playButton, true);
        const actions = await Promise.allSettled(videos.map(video => video.play()));
        if (request !== currentRequest) return;
        if (actions.some(action => action.status === "rejected")) {
            pause();
            showError(status);
            return;
        }
        const synchronizedTime = leader.currentTime;
        videos.slice(1).forEach(video => seekVideo(video, synchronizedTime));
        cancelAnimationFrame(animation);
        update();
    }

    function seek(time) {
        videos.forEach(video => {
            loadVideo(video);
            seekVideo(video, time);
        });
        if (!playing) update();
    }

    playButton.addEventListener("click", () => {
        auto = false;
        if (playing) pause();
        else play();
    });
    slider?.addEventListener("input", () => seek(Number(slider.value) / 10));
    leader.addEventListener("seeked", () => { if (!playing) update(); });
    update();

    if (group.dataset.sync === "hero") {
        const observer = new IntersectionObserver(([entry]) => {
            if (entry.isIntersecting && auto && !playing) play();
            else if (!entry.isIntersecting && playing) pause();
        }, {threshold: 0.15});
        observer.observe(group);
        reducedMotion.addEventListener("change", event => {
            if (event.matches && auto) {
                auto = false;
                pause();
            }
        });
    }
    return pause;
}

function galleryCard(card) {
    const videos = Object.fromEntries(
        Array.from(card.querySelectorAll("video"), video => [video.dataset.media, video])
    );
    const viewToggle = card.querySelector("[data-view-toggle]");
    const play = card.querySelector("[data-clip-play]");
    const clipView = card.querySelector(".clip-view");
    const status = card.querySelector(".local-status");
    const stage = card.querySelector(".clip-stage");
    let selectedView = "edit";
    let playing = false;
    let userPaused = false;
    let playbackRequest = 0;

    Object.values(videos).forEach(video => video.removeAttribute("controls"));

    function playActive() {
        const request = ++playbackRequest;
        const video = videos[card.dataset.view];
        loadVideo(video);
        playing = true;
        setPlaybackButton(play, true);
        status.textContent = "";
        video.play().catch(() => {
            if (request === playbackRequest && playing) {
                playing = false;
                setPlaybackButton(play, false);
                showError(status);
            }
        });
    }

    function pause() {
        playbackRequest += 1;
        playing = false;
        Object.values(videos).forEach(video => video.pause());
        setPlaybackButton(play, false);
    }

    function switchView(view) {
        if (card.dataset.view === view) return;
        const active = videos[card.dataset.view];
        const time = active.currentTime;
        active.pause();
        card.dataset.view = view;
        const next = videos[view];
        loadVideo(next);
        seekVideo(next, time);
        clipView.textContent = view === "input" ? "Input video" : "ECLIPSE";
        viewToggle.textContent = view === "input" ? "Show edit" : "Show input";
        if (playing) playActive();
    }

    viewToggle.addEventListener("click", () => {
        selectedView = card.dataset.view === "input" ? "edit" : "input";
        switchView(selectedView);
    });
    stage.addEventListener("pointerenter", event => {
        if (pointerWithHover.matches && event.pointerType === "mouse") switchView("input");
    });
    stage.addEventListener("pointerleave", event => {
        if (pointerWithHover.matches && event.pointerType === "mouse") switchView(selectedView);
    });
    play.addEventListener("click", () => {
        userPaused = playing;
        if (playing) pause();
        else playActive();
    });
    const observer = new IntersectionObserver(([entry]) => {
        if (entry.isIntersecting) {
            if (!reducedMotion.matches && !userPaused && !playing) playActive();
        } else if (playing) {
            pause();
        }
    }, {threshold: 0.35});
    observer.observe(card);
    reducedMotion.addEventListener("change", event => {
        if (event.matches) pause();
    });
}

document.querySelectorAll(".edit-card").forEach(galleryCard);
document.querySelectorAll("[data-sync=hero]").forEach(synchronize);

const comparisonPanels = Array.from(document.querySelectorAll(".compare-case"));
const comparisonButtons = Array.from(document.querySelectorAll("[data-compare-target]"));
const pauseComparison = comparisonPanels.map(synchronize);

comparisonPanels.forEach((panel, index) => { panel.hidden = index !== 0; });
comparisonButtons.forEach(button => button.addEventListener("click", () => {
    comparisonPanels.forEach((panel, index) => {
        if (panel.id !== button.dataset.compareTarget && !panel.hidden) pauseComparison[index]();
        panel.hidden = panel.id !== button.dataset.compareTarget;
    });
    comparisonButtons.forEach(tab => tab.setAttribute("aria-pressed", String(tab === button)));
}));

const copyButton = document.querySelector(".copy-button");
const copyStatus = document.querySelector(".copy-status");
copyButton.addEventListener("click", async () => {
    const citation = document.querySelector("#citation-text");
    try {
        await navigator.clipboard.writeText(citation.textContent);
        copyStatus.textContent = "Copied";
    } catch {
        const range = document.createRange();
        range.selectNodeContents(citation);
        window.getSelection()?.removeAllRanges();
        window.getSelection()?.addRange(range);
        copyStatus.textContent = "Citation selected for copying";
    }
});
