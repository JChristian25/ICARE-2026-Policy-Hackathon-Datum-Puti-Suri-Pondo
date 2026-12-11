mod illustration;
pub mod showcase;

use std::sync::LazyLock;

use fframes::{
    AudioMap, AudioTimestamp, AudioTrack, Duration, FFramesContext, FFramesSyncedVideoFrame, Frame,
    Scene, Scenes, Svgr, Video,
    animation::{AnimationRuntime, Easing},
    include_media_dir, svgr,
};

include_media_dir!(pub struct DemoMedia, "media");

pub const WIDTH: usize = 1920;
pub const HEIGHT: usize = 1080;

const INK: &str = "#0b0b0c";
const PAPER: &str = "#f8f8f6";
const MUTED: &str = "#b6b6b3";
const RUN_TIME: f32 = 196.;
const FONT: &str = "Inter Variable";

#[derive(Debug)]
pub struct Demo {
    chapters: [Chapter; 8],
}

impl Demo {
    pub fn new() -> Self {
        Self {
            chapters: [
                Chapter::Opening,
                Chapter::Ranking,
                Chapter::LocalCase,
                Chapter::Capacity,
                Chapter::NationalContracts,
                Chapter::HearingPacket,
                Chapter::Closing,
                Chapter::Credits,
            ],
        }
    }
}

static VTT_CUES: LazyLock<Vec<(f32, f32, &'static str)>> = LazyLock::new(|| parse_vtt());

fn parse_vtt_ts(ts: &str) -> Option<f32> {
    let mut parts = ts.trim().split(':');
    match (parts.next(), parts.next(), parts.next(), parts.next()) {
        (Some(h), Some(m), Some(s), None) => {
            let h: f32 = h.parse().ok()?;
            let m: f32 = m.parse().ok()?;
            let s: f32 = s.parse().ok()?;
            Some(h * 3600. + m * 60. + s)
        }
        (Some(m), Some(s), None, None) => {
            let m: f32 = m.parse().ok()?;
            let s: f32 = s.parse().ok()?;
            Some(m * 60. + s)
        }
        _ => None,
    }
}

fn parse_vtt() -> Vec<(f32, f32, &'static str)> {
    let raw = include_str!("../media/narration.vtt");
    let mut cues = Vec::new();
    let mut lines = raw.lines().peekable();
    while let Some(line) = lines.next() {
        if let Some((start_s, end_s)) = line.split_once("-->") {
            let end_s = end_s.split_whitespace().next().unwrap_or("");
            if let (Some(start), Some(end)) = (parse_vtt_ts(start_s), parse_vtt_ts(end_s)) {
                let text = lines
                    .by_ref()
                    .find(|l| !l.trim().is_empty())
                    .map(str::trim)
                    .unwrap_or("");
                if !text.is_empty() {
                    cues.push((start, end, text));
                }
            }
        }
    }
    cues
}

fn render_caption(t: f32) -> Svgr<'static> {
    let Some((_, _, text)) = VTT_CUES
        .iter()
        .find(|(start, end, _)| t >= *start && t < *end)
    else {
        return Svgr::empty();
    };
    svgr!(
        <text x="960" y="1016" text-anchor="middle" font-family={FONT} font-size="36"
            font-weight="500" fill={PAPER} stroke="#000000" stroke-width="4"
            stroke-linejoin="round" paint-order="stroke">{*text}</text>
    )
}

impl Default for Demo {
    fn default() -> Self {
        Self::new()
    }
}

impl Video for Demo {
    const FPS: usize = 30;
    const WIDTH: usize = WIDTH;
    const HEIGHT: usize = HEIGHT;

    fn duration(&self) -> Duration<'_> {
        Duration::Auto
    }

    fn audio(&self) -> AudioMap<'_> {
        AudioMap::from([AudioTrack::new(
            "score-pitch.wav",
            AudioTimestamp::Second(0.)..AudioTimestamp::Second(RUN_TIME),
        )
        .gain_db(-18.)
        .duck_under_voice()])
    }

    fn define_scenes(&self) -> Scenes<'_> {
        Scenes::from(
            self.chapters
                .iter()
                .map(|chapter| chapter as &dyn Scene)
                .collect::<Vec<_>>(),
        )
    }

    fn render_frame<'a>(&'a self, frame: Frame, ctx: &FFramesContext<'a, '_>) -> Svgr<'a> {
        let t = frame.seconds();
        svgr!(
            <svg xmlns="http://www.w3.org/2000/svg" width={WIDTH} height={HEIGHT} viewBox="0 0 1920 1080">
                {ctx.render_scenes(&frame)}
                {render_caption(t)}
            </svg>
        )
    }
}

#[derive(Debug)]
enum Chapter {
    Opening,
    Ranking,
    LocalCase,
    Capacity,
    NationalContracts,
    HearingPacket,
    Closing,
    Credits,
}

impl Scene for Chapter {
    fn name(&self) -> &'static str {
        match self {
            Self::Opening => "Opening",
            Self::Ranking => "Ranking",
            Self::LocalCase => "LocalCase",
            Self::Capacity => "Capacity",
            Self::NationalContracts => "NationalContracts",
            Self::HearingPacket => "HearingPacket",
            Self::Closing => "Closing",
            Self::Credits => "Credits",
        }
    }

    fn duration(&self) -> Duration<'_> {
        Duration::Seconds(match self {
            Self::Opening => 25.,
            Self::Ranking => 32.,
            Self::LocalCase => 30.,
            Self::Capacity => 24.,
            Self::NationalContracts => 19.,
            Self::HearingPacket => 44.,
            Self::Closing => 14.,
            Self::Credits => 8.,
        })
    }

    fn audio(&self) -> AudioMap<'_> {
        match self {
            Self::Opening => AudioMap::from([
                voice("pitch-door.mp3", 0.14),
                voice("pitch-bag.mp3", 5.32),
                voice("pitch-public.mp3", 10.25),
                voice("pitch-review.mp3", 15.58),
                effect("sfx-storm.wav", 0., illustration::QUEUE_IN, -7.),
                effect("sfx-water-door.wav", 0., 1.38, -8.),
                effect("sfx-fabric.wav", 6.46, 1.02, -13.),
                effect("sfx-impact.wav", 9.65, 0.7, -21.),
                effect("sfx-shutter.wav", illustration::QUEUE_IN - 0.05, 0.58, -17.),
            ]),
            Self::Ranking => AudioMap::from([
                voice("pitch-overview.mp3", 0.45),
                voice("pitch-baseline.mp3", 5.30),
                voice("pitch-basis.mp3", 15.10),
                voice("pitch-rerank.mp3", 22.85),
                effect("sfx-impact.wav", 5.04, 0.7, -21.),
                effect("sfx-page.wav", 15.04, 0.6, -20.),
                effect("sfx-click.wav", 27.22, 0.16, -14.),
                effect("sfx-click.wav", 31.56, 0.16, -15.),
            ]),
            Self::LocalCase => AudioMap::from([
                voice("pitch-cebu.mp3", 0.42),
                voice("pitch-filing.mp3", 10.36),
                voice("pitch-records.mp3", 19.35),
                effect("sfx-click.wav", 9.84, 0.16, -14.),
                effect("sfx-page.wav", 19.03, 0.6, -17.),
                effect("sfx-page.wav", 23.02, 0.6, -20.),
            ]),
            Self::Capacity => AudioMap::from([
                voice("pitch-slots.mp3", 0.42),
                voice("pitch-coverage.mp3", 12.18),
                voice("pitch-queue.mp3", 19.42),
                effect("sfx-click.wav", 8.54, 0.16, -15.),
                effect("sfx-impact.wav", 12.04, 0.7, -21.),
            ]),
            Self::NationalContracts => AudioMap::from([
                voice("pitch-national.mp3", 0.38),
                voice("pitch-signals.mp3", 5.05),
                voice("pitch-national_records.mp3", 15.22),
                effect("sfx-click.wav", 4.29, 0.16, -15.),
                effect("sfx-page.wav", 15.02, 0.6, -20.),
            ]),
            Self::HearingPacket => AudioMap::from([
                voice("pitch-shortlist.mp3", 0.44),
                voice("pitch-question.mp3", 6.65),
                voice("pitch-request.mp3", 14.16),
                voice("pitch-packet.mp3", 21.12),
                voice("pitch-packet_read.mp3", 30.92),
                voice("pitch-hearing.mp3", 38.95),
                effect("sfx-click.wav", 2.27, 0.16, -14.),
                effect("sfx-click.wav", 7.33, 0.16, -15.),
                effect("sfx-click.wav", 13.04, 0.16, -15.),
                effect("sfx-click.wav", 14.63, 0.16, -15.),
                effect("sfx-click.wav", 20.70, 0.16, -15.),
                effect("sfx-page.wav", 21.02, 0.6, -15.),
                effect("sfx-page.wav", 39.74, 0.6, -16.),
            ]),
            Self::Closing => AudioMap::from([
                voice("pitch-shelter.mp3", 0.50),
                voice("pitch-next_budget.mp3", 6.10),
                effect("sfx-shelter.wav", 0., 12., -11.),
                effect("sfx-fabric.wav", 3.4, 1.02, -19.),
            ]),
            Self::Credits => AudioMap::from([
                voice("pitch-outro.mp3", 1.02),
                effect("sfx-impact.wav", 0.04, 0.7, -21.),
            ]),
        }
    }

    fn render_frame<'a>(&'a self, frame: Frame, ctx: &FFramesContext<'a, '_>) -> Svgr<'a> {
        let t = frame.seconds();
        let content = match self {
            Self::Opening => opening(&frame, ctx),
            Self::Ranking => ranking(&frame, ctx),
            Self::LocalCase => local_case(&frame, ctx),
            Self::Capacity => capacity(&frame, ctx),
            Self::NationalContracts => national(&frame, ctx),
            Self::HearingPacket => hearing(&frame, ctx),
            Self::Closing => closing(t),
            Self::Credits => credits(ctx, t),
        };
        let entry = match self {
            Self::Opening | Self::Closing | Self::Credits => Svgr::empty(),
            Self::NationalContracts => gate(t),
            _ => shutter(t, 0.48),
        };
        svgr!(<g>{stage(matches!(self, Self::NationalContracts))}{content}{entry}</g>)
    }
}

fn voice(file: &str, start: f32) -> AudioTrack<'_> {
    AudioTrack::new(file, AudioTimestamp::Second(start)..AudioTimestamp::Eof).voice()
}

fn effect(file: &str, at: f32, length: f32, gain: f32) -> AudioTrack<'_> {
    AudioTrack::new(
        file,
        AudioTimestamp::Second(at)..AudioTimestamp::Second(at + length),
    )
    .gain_db(gain)
}

#[derive(Clone, Copy)]
struct Rect {
    x: f32,
    y: f32,
    w: f32,
    h: f32,
}

impl Rect {
    const fn new(x: f32, y: f32, w: f32, h: f32) -> Self {
        Self { x, y, w, h }
    }

    fn to(self, other: Self, mix: f32) -> Self {
        let mix_value = |from, to| from + (to - from) * mix;
        Self::new(
            mix_value(self.x, other.x),
            mix_value(self.y, other.y),
            mix_value(self.w, other.w),
            mix_value(self.h, other.h),
        )
    }

    fn fit(self, into: Self) -> Self {
        let scale = (into.w / self.w).min(into.h / self.h);
        let w = self.w * scale;
        let h = self.h * scale;
        Self::new(into.x + (into.w - w) / 2., into.y + (into.h - h) / 2., w, h)
    }
}

const SCREEN: Rect = Rect::new(85., 191., 1750., 721.);
static CURVE: LazyLock<AnimationRuntime> =
    LazyLock::new(|| AnimationRuntime::new(1., &Easing::EaseInOut));
static REVEAL: LazyLock<AnimationRuntime> =
    LazyLock::new(|| AnimationRuntime::new(1., &Easing::EaseOut));

fn ease(t: f32, start: f32, end: f32) -> f32 {
    CURVE.solve(&((t - start) / (end - start)).clamp(0., 1.))
}

fn arrive(t: f32, start: f32, end: f32) -> f32 {
    REVEAL.solve(&((t - start) / (end - start)).clamp(0., 1.))
}

fn stage<'a>(national: bool) -> Svgr<'a> {
    let spot = if national { "#262627" } else { "#202020" };
    svgr!(<g>
        <defs>
            <radialGradient id="studio-light" cx="52%" cy="30%" r="78%">
                <stop offset="0" stop-color={spot} />
                <stop offset="1" stop-color={INK} />
            </radialGradient>
            <linearGradient id="light-band" x1="0" x2="1" y1="0" y2="1">
                <stop offset="0" stop-color="#fff" stop-opacity="0.06" />
                <stop offset="0.7" stop-color="#fff" stop-opacity="0.02" />
                <stop offset="1" stop-color="#fff" stop-opacity="0" />
            </linearGradient>
            <filter id="silver" color-interpolation-filters="sRGB">
                <feColorMatrix type="saturate" values="0" />
            </filter>
        </defs>
        <rect width={WIDTH} height={HEIGHT} fill="url(#studio-light)" />
        <path d="M0 0 H620 L0 720 Z M720 0 H820 L0 940 V830 Z" fill="url(#light-band)" />
        <path d="M85 948 H1835" stroke="#393938" stroke-width="1" />
    </g>)
}

/// Each time is a source time in the original browser recording. The crop
/// changes the camera framing without moving the browser's content or controls.
fn footage<'a>(
    frame: &Frame,
    ctx: &FFramesContext<'a, '_>,
    file: &str,
    seconds: f32,
    crop: Rect,
    bounds: Rect,
    focus: Option<(Rect, f32)>,
) -> Svgr<'a> {
    let Some(video) = frame.video_frame_at(ctx, file, f64::from(seconds), None) else {
        return svgr!(<text x="100" y="560" fill={PAPER} font-family={FONT} font-size="32">"Capture unavailable: " {file.to_owned()}</text>);
    };
    let image = video.into_image();
    let panel = crop.fit(bounds);
    let view_box = format!("{} {} {} {}", crop.x, crop.y, crop.w, crop.h);
    let corners = focus.map(|(r, opacity)| {
        let scale = panel.w / crop.w;
        let x = panel.x + (r.x - crop.x) * scale;
        let y = panel.y + (r.y - crop.y) * scale;
        focus_corners(Rect::new(x, y, r.w * scale, r.h * scale), opacity)
    });
    svgr!(<g>
        <rect x={panel.x - 2.} y={panel.y + 7.} width={panel.w + 4.} height={panel.h + 10.} fill="#070707" opacity="0.75" />
        <rect x={panel.x - 1.} y={panel.y - 1.} width={panel.w + 2.} height={panel.h + 2.} fill="#555" />
        <svg x={panel.x} y={panel.y} width={panel.w} height={panel.h} viewBox={view_box} overflow="hidden">
            <image x="0" y="0" width="1440" height="900" href={image.href()} filter="url(#silver)" />
        </svg>
        {corners}
    </g>)
}

fn focus_corners<'a>(r: Rect, opacity: f32) -> Svgr<'a> {
    let n = 29.0_f32.min(r.w / 3.).min(r.h / 3.) * (0.25 + 0.75 * opacity);
    let x2 = r.x + r.w;
    let y2 = r.y + r.h;
    let path = format!(
        "M{left} {lt}V{top}H{tl} M{tr} {top}H{right}V{lt} M{right} {rb}V{bottom}H{tr} M{tl} {bottom}H{left}V{rb}",
        left = r.x,
        top = r.y,
        right = x2,
        bottom = y2,
        lt = r.y + n,
        tl = r.x + n,
        tr = x2 - n,
        rb = y2 - n,
    );
    svgr!(<g fill="none" opacity={opacity}>
        <path d={path.clone()} stroke="#fff" stroke-width="5" />
        <path d={path} stroke="#111" stroke-width="2.5" />
    </g>)
}

fn label<'a>(scope: &'a str, title: &'a str, t: f32) -> Svgr<'a> {
    let progress = arrive(t, 0.10, 0.68);
    let shift = 16. * (1. - progress);
    let transform = format!("translate(0 {shift})");
    svgr!(<g font-family={FONT}>
        <path d="M85 77 H123" stroke={MUTED} stroke-width="2" />
        <g opacity={progress} transform={transform}>
            <text x="140" y="85" fill={MUTED} font-size="25" font-weight="600" letter-spacing="3">{scope}</text>
            <text x="85" y="153" fill={PAPER} font-size="56" font-weight="700" letter-spacing="-1.8">{title}</text>
        </g>
    </g>)
}

fn shutter<'a>(t: f32, duration: f32) -> Svgr<'a> {
    if t >= duration {
        return Svgr::empty();
    }
    let edge = -120. + 2430. * arrive(t, 0., duration);
    let lower = edge - 290.;
    let pane = format!("M{edge} 0H2500V1080H{lower}Z");
    let line = format!("M{edge} 0L{lower} 1080");
    let opacity = 1. - ease(t, duration * 0.55, duration);
    svgr!(<g opacity={opacity}>
        <path d={pane} fill="#101010" />
        <path d={line} stroke="#6a6a68" stroke-width="2" />
    </g>)
}

fn gate<'a>(t: f32) -> Svgr<'a> {
    if t >= 0.66 {
        return Svgr::empty();
    }
    let aperture = 957. * ease(t, 0., 0.66);
    let side = 960. - aperture;
    svgr!(<g>
        <rect width={side} height={HEIGHT} fill="#090909" />
        <rect x={WIDTH as f32 - side} width={side} height={HEIGHT} fill="#090909" />
        <rect x={side} width="2" height={HEIGHT} fill="#757575" opacity="0.42" />
        <rect x={WIDTH as f32 - side} width="2" height={HEIGHT} fill="#757575" opacity="0.42" />
    </g>)
}

fn mark<'a>(ctx: &FFramesContext<'a, '_>, x: f32, y: f32, size: f32) -> Svgr<'a> {
    let Some(logo) = ctx.get_image("tatag-mark.png") else {
        return Svgr::empty();
    };
    svgr!(<image x={x} y={y} width={size} height={size} href={logo.href()} />)
}

fn opening<'a>(frame: &Frame, ctx: &FFramesContext<'a, '_>) -> Svgr<'a> {
    let t = frame.seconds();
    if t < illustration::QUEUE_IN {
        return illustration::storm(t);
    }
    let local = t - illustration::QUEUE_IN;
    let lens = Rect::new(252., 42., 1174., 466.)
        .to(Rect::new(256., 42., 1166., 392.), ease(local, 0.52, 2.45));
    let type_y = 185. + 25. * (1. - arrive(local, 0.10, 0.69));
    let brand = arrive(local, 1.24, 2.0);
    svgr!(<g font-family={FONT}>
        {footage(frame, ctx, "01-queue.webm", 3.2, lens, Rect::new(85., 260., 1750., 646.),
            Some((Rect::new(269., 185., 1133., 62.), ease(local, 2.1, 2.7))))}
        <text x="85" y="92" fill={MUTED} font-size="27" font-weight="600" letter-spacing="3">"LOCAL DISASTER FUNDS"</text>
        <text x="85" y={type_y} fill={PAPER} font-size="84" font-weight="700" letter-spacing="-3.5"
            opacity={arrive(local, 0.08, 0.57)}>"Which cases need follow-up?"</text>
        <g opacity={brand}>
            {mark(ctx, 1455., 125., 62.)}
            <text x="1534" y="169" fill={PAPER} font-size="37" font-weight="700">"TATAG-PONDO"</text>
        </g>
        {shutter(local, 0.44)}
    </g>)
}

fn ranking<'a>(frame: &Frame, ctx: &FFramesContext<'a, '_>) -> Svgr<'a> {
    let t = frame.seconds();
    if t < 5.0 {
        return svgr!(<g>
            {label("DECISION OVERVIEW", "Start with the local disaster fund filings", t)}
            {footage(frame, ctx, "02-overview.webm", 0.26, Rect::new(255., 20., 1166., 454.), SCREEN, None)}
        </g>);
    }
    if t < 22.0 {
        let local = t - 5.;
        return svgr!(<g>{stakes(local)}{shutter(local, 0.42)}</g>);
    }

    const REORDER: f32 = 27.52;
    let local = t - 22.;
    if t < REORDER {
        let source = 0.29 + (t - 25.76).max(0.);
        let crop = Rect::new(254., 29., 1162., 595.)
            .to(Rect::new(255., 103., 1160., 327.), ease(t, 23.40, 24.85));
        let focus = ease(t, 24.20, 24.8);
        return svgr!(<g>
            {label("PRIORITY EXPLORER", "Choose how to rank the reported gap", local)}
            {footage(frame, ctx, "03-ranking.webm", source, crop, SCREEN,
                Some((Rect::new(721., 141., 207., 44.), focus)))}
            {shutter(local, 0.4)}
        </g>);
    }
    // Skip the captured network wait between the control change and ranked rows.
    let local = t - REORDER;
    let source = (2.92 + local).min(3.88) + (t - 30.25).max(0.);
    let crop = Rect::new(254., 31., 1161., 585.)
        .to(Rect::new(257., 213., 1160., 340.), ease(local, 0.52, 1.6));
    let caluya = ease(local, 1.52, 2.05);
    svgr!(<g>
        {label("PRIORITY EXPLORER", "Caluya moves up to second", local)}
        {footage(frame, ctx, "03-ranking.webm", source, crop, SCREEN,
            Some((Rect::new(269., 433., 1134., 115.), caluya)))}
        {shutter(local, 0.37)}
    </g>)
}

fn local_case<'a>(frame: &Frame, ctx: &FFramesContext<'a, '_>) -> Svgr<'a> {
    let t = frame.seconds();
    if t < 10. {
        let source = 0.30 + (t - 5.77).max(0.);
        let crop = Rect::new(255., 32., 1164., 438.)
            .to(Rect::new(258., 67., 1158., 379.), ease(t, 0.42, 1.72))
            .to(Rect::new(258., 45., 1158., 489.), ease(t, 7.7, 8.55));
        return svgr!(<g>
            {label("CEBU CITY  /  LOCAL LDRRMF", "Two fiscal years in the case file", t)}
            {footage(frame, ctx, "04-case.webm", source, crop, SCREEN,
                Some((Rect::new(551., 315., 282., 119.), ease(t, 1.1, 1.7) * (1. - ease(t, 5.1, 5.6)))))}
        </g>);
    }
    if t < 19. {
        let local = t - 10.;
        let crop = Rect::new(252., 72., 1170., 438.)
            .to(Rect::new(254., 176., 704., 300.), ease(local, 2.78, 4.42));
        return svgr!(<g>
            {label("CEBU CITY  /  LOCAL LDRRMF", "Follow the figures to the filing", local)}
            {footage(frame, ctx, "05-provenance.webm", (0.22 + local * 0.71).min(4.93), crop, SCREEN,
                Some((Rect::new(269., 334., 670., 63.), ease(local, 4.85, 5.48))))}
        </g>);
    }
    let local = t - 19.;
    svgr!(<g>{illustration::review_desk(local)}{shutter(local, 0.44)}</g>)
}

/// Editorial graphics use the published baseline visible in the Overview take.
fn stakes<'a>(t: f32) -> Svgr<'a> {
    let reveal = arrive(t, 9.88, 10.86);
    let right = arrive(t, 3.82, 4.52);
    let note = arrive(t, 1.1, 1.58);
    let filing_label = arrive(t, 0.5, 1.32) * (1. - ease(t, 9.27, 9.88));
    let year_arrow = ease(t, 1.58, 2.5);
    let number_y = 501. + (1. - reveal) * 120.;
    let case_y = 497. + (1. - right) * 90.;
    let scale_w = 458. * 213. / 1686. * right;
    svgr!(<g font-family={FONT}>
        {label("FY2023–FY2024  /  LOCAL DISASTER FUNDS", "What the filings show", t)}
        <path d="M85 245 H1835 M1190 282 V686 M85 760 H1835" stroke="#626260" stroke-width="1" />
        <defs>
            <clipPath id="gap-amount-matte"><rect x="84" y="296" width="1075" height="230" /></clipPath>
            <clipPath id="gap-count-matte"><rect x="1247" y="329" width="590" height="195" /></clipPath>
        </defs>
        <g opacity={filing_label} fill={PAPER}>
            <text x="86" y="430" font-size="96" font-weight="700" letter-spacing="-4">"FY2023"</text>
            <path d="M479 401H648M628 384L648 401L628 418" fill="none" stroke={MUTED}
                stroke-width="4" stroke-linecap="round" stroke-linejoin="round" opacity={year_arrow} />
            <text x="690" y="430" font-size="96" font-weight="700" letter-spacing="-4" opacity={year_arrow}>"FY2024"</text>
            <text x="86" y="563" fill={MUTED} font-size="45" font-weight="500">"Bureau of Local Government Finance filings"</text>
        </g>
        <g clip-path="url(#gap-amount-matte)">
            <text x="85" y={number_y} fill={PAPER} font-size="208" font-weight="700" letter-spacing="-10" opacity={reveal}>"₱11.07B"</text>
        </g>
        <g clip-path="url(#gap-count-matte)">
            <text x="1249" y={case_y} fill={PAPER} font-size="157" font-weight="700" letter-spacing="-7" opacity={right}>"213"</text>
        </g>
        <g opacity={note}>
            <text x="90" y="582" opacity={reveal} fill={PAPER} font-size="51" font-weight="600">"FY2024 reported spending gap"</text>
            <text x="90" y="642" opacity={reveal} fill={MUTED} font-size="35">"Program budget minus reported spending"</text>
            <text x="1257" y="573" opacity={right} fill={PAPER} font-size="43" font-weight="600">"recurring review cases"</text>
            <text x="1257" y="628" opacity={right} fill={MUTED} font-size="35">"of 1,686 assessable LGUs"</text>
            <rect x="1257" y="663" width="458" height="6" fill="#434343" />
            {(scale_w > 0.5).then(|| svgr!(<rect x="1257" y="663" width={scale_w} height="6" fill={PAPER} />))}
            <text x="90" y="834" fill={MUTED} font-size="34">"Screening setting · Reported spending below 50% of the 70% program budget in both years"</text>
        </g>
    </g>)
}

fn capacity<'a>(frame: &Frame, ctx: &FFramesContext<'a, '_>) -> Svgr<'a> {
    let t = frame.seconds();
    if t < 12. {
        let source = if t < 7.4 {
            0.24
        } else {
            (1.69 + t - 7.4).min(5.49)
        };
        let crop = Rect::new(254., 126., 1168., 502.)
            .to(Rect::new(254., 190., 1168., 328.), ease(t, 2.2, 3.75));
        return svgr!(<g>
            {label("POLICY SIMULATOR  /  ILLUSTRATIVE SCENARIO", "What fits on the hearing agenda?", t)}
            {footage(frame, ctx, "06-simulator.webm", source, crop, SCREEN,
                Some((Rect::new(437., 447., 79., 37.), ease(t, 6.35, 7.0))))}
        </g>);
    }
    if t < 19. {
        let local = t - 12.;
        return svgr!(<g>{scenario_chart(local)}{shutter(local, 0.45)}</g>);
    }
    let local = t - 19.;
    let crop = Rect::new(612., 246., 808., 530.);
    svgr!(<g>
        {label("POLICY SIMULATOR  /  ILLUSTRATIVE SCENARIO", "Preview the hearing shortlist", local)}
        {footage(frame, ctx, "06-simulator.webm", (7.25 + local * 0.25).min(8.2), crop, SCREEN, None)}
        {shutter(local, 0.35)}
    </g>)
}

fn scenario_chart<'a>(t: f32) -> Svgr<'a> {
    let first = ease(t, 0.31, 1.3);
    let second = ease(t, 2.85, 4.14);
    let gain = arrive(t, 4.15, 4.68);
    svgr!(<g font-family={FONT}>
        {label("POLICY SIMULATOR  /  ILLUSTRATIVE SCENARIO", "What could a larger hearing cover?", t)}
        <text x="85" y="245" fill={MUTED} font-size="39">"Share of the ₱11.07B reported spending gap represented by each shortlist"</text>
        <path d="M408 345 V721 M1002 345 V721 M1596 345 V721" stroke="#535353" stroke-width="1" />
        <g fill={MUTED} font-size="29">
            <text x="408" y="320" text-anchor="middle">"0%"</text>
            <text x="1002" y="320" text-anchor="middle">"50%"</text>
            <text x="1596" y="320" text-anchor="middle">"100%"</text>
        </g>
        {chart_row(404., "25 slots", "73.1%", 0.731, first, "#a2a2a1")}
        {chart_row(606., "50 slots", "86.5%", 0.865, second, PAPER)}
        <g opacity={gain}>
            <path d="M1276.4 690 V720 H1435.6 V690" fill="none" stroke={PAPER} stroke-width="2" />
            <text x="1356" y="773" text-anchor="middle" fill={PAPER} font-size="36" font-weight="600">"+13.4 percentage points"</text>
        </g>
        <path d="M85 842 H1835" stroke="#535353" stroke-width="1" />
        <text x="85" y="900" fill={MUTED} font-size="31">"Same period, screening rule and ranking. Only hearing capacity changes."</text>
    </g>)
}

fn chart_row<'a>(
    y: f32,
    slots: &'a str,
    percent: &'a str,
    share: f32,
    progress: f32,
    fill: &'a str,
) -> Svgr<'a> {
    let width = 1188. * share * progress;
    svgr!(<g>
        <text x="85" y={y + 54.} fill={PAPER} font-size="58" font-weight="600">{slots}</text>
        <rect x="408" y={y} width="1188" height="68" fill="#313131" />
        {(width > 0.5).then(|| svgr!(<rect x="408" y={y} width={width} height="68" fill={fill} />))}
        <text x="1835" y={y + 56.} text-anchor="end" fill={PAPER} font-size="64" font-weight="700"
            opacity={progress}>{percent}</text>
    </g>)
}

fn national<'a>(frame: &Frame, ctx: &FFramesContext<'a, '_>) -> Svgr<'a> {
    let t = frame.seconds();
    let (title, start, source, crop, focus) = if t < 4.49 {
        (
            "A separate review for national projects",
            0.,
            0.32 + (t - 2.30).max(0.),
            Rect::new(252., 16., 1171., 462.),
            None,
        )
    } else if t < 15.02 {
        let local = t - 4.49;
        (
            "Read the schedule and award indicators",
            4.49,
            (3.65 + local).min(4.45),
            Rect::new(254., 68., 1167., 382.)
                .to(Rect::new(254., 298., 1164., 150.), ease(local, 1.12, 2.9)),
            Some((Rect::new(270., 315., 563., 121.), ease(local, 2.55, 3.2))),
        )
    } else {
        (
            "Check the records behind the flags",
            15.02,
            6.75,
            Rect::new(254., 252., 1166., 412.),
            None,
        )
    };
    svgr!(<g>
        {label("NATIONAL FLOOD-CONTROL CONTRACTS  /  DPWH", title, t - start)}
        {footage(frame, ctx, "07-dpwh.webm", source, crop, SCREEN, focus)}
        {if start > 0. { shutter(t - start, 0.34) } else { Svgr::empty() }}
    </g>)
}

fn hearing<'a>(frame: &Frame, ctx: &FFramesContext<'a, '_>) -> Svgr<'a> {
    let t = frame.seconds();
    if t >= 38.70 {
        let local = t - 38.70;
        return svgr!(<g>{illustration::review_room(local)}{shutter(local, 0.43)}</g>);
    }

    let (title, file, source, crop, local, focus) = if t < 6.0 {
        let source = (0.24 + (t - 1.84).max(0.)).min(1.95) + (t - 5.62).max(0.);
        let crop = Rect::new(252., 28., 1170., 420.)
            .to(Rect::new(254., 84., 1164., 224.), ease(t, 0.56, 1.63));
        (
            "Put Cebu City on the local agenda",
            "08-shortlist.webm",
            source,
            crop,
            t,
            None,
        )
    } else if t < 14.2 {
        let local = t - 6.;
        let source = if local < 6.54 {
            (0.22 + (local - 0.7).max(0.)).min(1.58)
        } else {
            (1.58 + local - 6.54).min(2.13)
        };
        let crop = Rect::new(636., 172., 770., 438.)
            .to(Rect::new(642., 472., 762., 356.), ease(local, 1.6, 2.45));
        (
            "Choose the hearing question",
            "09-followups.webm",
            source,
            crop,
            local,
            None,
        )
    } else if t < 21. {
        let local = t - 14.2;
        let source = if local < 4.68 {
            (2.13 + local).min(3.23)
        } else {
            (3.23 + (local - 4.68) * 0.80).min(4.82)
        };
        let crop = Rect::new(642., 472., 762., 356.)
            .to(Rect::new(252., 14., 1168., 642.), ease(local, 4.78, 6.15));
        (
            "Choose which records to request",
            "09-followups.webm",
            source,
            crop,
            local,
            None,
        )
    } else if t < 30.4 {
        let local = t - 21.;
        let source = (0.24 + (local - 2.45).max(0.)).min(3.68);
        let crop = Rect::new(350., 148., 974., 416.)
            .to(Rect::new(377., 296., 922., 288.), ease(local, 3.48, 5.25));
        (
            "The generated hearing packet",
            "10-packet.webm",
            source,
            crop,
            local,
            Some((Rect::new(410., 484., 528., 26.), ease(local, 6.0, 6.6))),
        )
    } else {
        let local = t - 30.4;
        (
            "The question and supporting records",
            "10-packet.webm",
            5.6,
            Rect::new(386., 580., 909., 176.),
            local,
            Some((Rect::new(398., 586., 882., 154.), ease(local, 0.52, 1.10))),
        )
    };
    svgr!(<g>
        {label("HEARING AGENDA  /  LOCAL LDRRMF", title, local)}
        {footage(frame, ctx, file, source, crop, SCREEN, focus)}
        {if t >= 6.0 { shutter(local, 0.34) } else { Svgr::empty() }}
    </g>)
}

fn closing<'a>(t: f32) -> Svgr<'a> {
    if t < 6. {
        illustration::shelter_return(t)
    } else {
        illustration::shelter_morning(t - 6.)
    }
}

fn credits<'a>(ctx: &FFramesContext<'a, '_>, t: f32) -> Svgr<'a> {
    let lockup = arrive(t, 0.06, 0.83);
    let tagline = arrive(t, 0.66, 1.54);
    let team = arrive(t, 1.35, 2.09);
    let line = 128. * tagline;
    let shift = format!("translate(0 {})", (1. - tagline) * 37.);
    svgr!(<g font-family={FONT}>
        <defs><clipPath id="wordmark-aperture"><rect x="146" y="216" width={(lockup * 1510.).max(1.)} height="214" /></clipPath></defs>
        <g clip-path="url(#wordmark-aperture)" opacity={lockup}>
            {mark(ctx, 150., 239., 152.)}
            <text x="339" y="372" fill={PAPER} font-size="150" font-weight="700" letter-spacing="-8">"TATAG-PONDO"</text>
        </g>
        <g transform={shift} opacity={tagline}>
            <text x="150" y="514" fill={PAPER} font-size="58" font-weight="500" letter-spacing="-1.5">"From review leads to hearing-ready evidence"</text>
            {(line > 0.5).then(|| svgr!(<rect x="150" y="610" width={line} height="2" fill={MUTED} />))}
        </g>
        <text x="150" y="687" fill={MUTED} font-size="35" font-weight="600" opacity={team}>"Team Datum Puti · ICARE 2026 Policy Hackathon"</text>
    </g>)
}
