#[cfg(all(
    feature = "dynamic-linking",
    any(target_os = "macos", target_os = "linux"),
    not(target_feature = "crt-static"),
))]
use fframes_dylib as _;

use fframes::{
    AudioMixOptions, CombinedMediaProvider, EncoderOptions, LimiterOptions, MediaDirectory,
    MediaProcessingOptions, RenderOptions, StaticMediaProvider, cli,
};
use fframes_skia_renderer::{SkiaFFramesRenderer, SkiaPipelineConfig, vulkan::SkiaVulkanCtx};
use std::process::ExitCode;
use tatag_pondo_video::{DemoMedia, HEIGHT, WIDTH, showcase::Showcase};

fn main() -> ExitCode {
    let base = DemoMedia::prepare().expect("load original score, logo and fonts");
    let directory = MediaDirectory::read_folder("showcase/media").expect("open showcase media");
    let recordings = directory
        .process_media_source_with_options(MediaProcessingOptions {
            decode_video_audio: false,
        })
        .expect("load showcase media");
    let original_directory = MediaDirectory::read_folder("footage").expect("open original footage");
    let original = original_directory
        .process_media_source_with_options(MediaProcessingOptions {
            decode_video_audio: false,
        })
        .expect("load original opening footage");
    let media =
        CombinedMediaProvider::from([&base as &dyn fframes::MediaProvider, &recordings, &original]);
    let video = Showcase::new();
    let gpu = SkiaVulkanCtx::new(WIDTH, HEIGHT).expect("set up Vulkan");
    let backend = SkiaFFramesRenderer::new_vulkan(&gpu, SkiaPipelineConfig::default())
        .expect("set up Skia rendering");

    cli::new(
        &video,
        RenderOptions {
            media: Some(&media),
            default_font: "Inter Variable",
            video_encoder_options: EncoderOptions {
                preferred_encoder: Some("libx264"),
                codec_params: Some(&[("crf", "17"), ("preset", "fast"), ("tune", "animation")]),
                ..Default::default()
            },
            audio_mix: AudioMixOptions {
                master_gain_db: 2.5,
                limiter: Some(LimiterOptions {
                    ceiling_db: -1.7,
                    ..Default::default()
                }),
                ..Default::default()
            },
            ..Default::default()
        },
    )
    .backend(backend)
    .preview(fframes_native_player::cli_preview)
    .default_output("tatag-pondo-noir.mp4")
    .run()
}
