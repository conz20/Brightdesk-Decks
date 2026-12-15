//! Brightdesk-owned Node-API boundary around the selected DeckCraft PresentationML reader/writer.
//! This module performs all document conversion locally and has no network or UI code.

use deckcraft_model::Presentation;
use napi::bindgen_prelude::Buffer;
use napi_derive::napi;

const MAX_PPTX_BYTES: usize = 50 * 1024 * 1024;
const MAX_PRESENTATION_JSON_BYTES: usize = 50 * 1024 * 1024;

#[napi(object)]
pub struct PptxSlideSummary {
    pub title: String,
    pub body: String,
    pub notes: String,
}

#[napi(object)]
pub struct PptxImportResult {
    #[napi(js_name = "presentationJson")]
    pub presentation_json: String,
    pub slides: Vec<PptxSlideSummary>,
    #[napi(js_name = "missingSlides")]
    pub missing_slides: Vec<String>,
    pub warnings: Vec<String>,
}

#[napi(object)]
pub struct NativeEngineInfo {
    pub name: String,
    #[napi(js_name = "deckcraftVersion")]
    pub deckcraft_version: String,
    #[napi(js_name = "deckcraftCommit")]
    pub deckcraft_commit: String,
    #[napi(js_name = "craftLibsCommit")]
    pub craft_libs_commit: String,
    #[napi(js_name = "maxPptxBytes")]
    pub max_pptx_bytes: f64,
    #[napi(js_name = "localProcessing")]
    pub local_processing: bool,
    #[napi(js_name = "networkAccess")]
    pub network_access: bool,
}

fn import_pptx_bytes(bytes: &[u8]) -> Result<PptxImportResult, String> {
    ensure_pptx_size(bytes.len())?;

    let (presentation, missing_slides, warnings) =
        deckcraft_pptx::import_report(bytes).map_err(|error| error.to_string())?;

    let slides = presentation
        .slides
        .iter()
        .map(|slide| {
            let title = slide.title();
            let mut title_shape_skipped = false;
            let body = slide
                .shapes
                .iter()
                .filter_map(|shape| shape.text.as_ref().map(|text| text.text()))
                .filter_map(|text| {
                    if text.trim().is_empty() {
                        return None;
                    }
                    if !title.is_empty() && !title_shape_skipped && text.trim() == title.trim() {
                        title_shape_skipped = true;
                        return None;
                    }
                    Some(text)
                })
                .collect::<Vec<_>>()
                .join("\n");
            PptxSlideSummary {
                title,
                body,
                notes: slide.notes_text(),
            }
        })
        .collect::<Vec<_>>();

    let presentation_json =
        serde_json::to_string(&presentation).map_err(|error| error.to_string())?;
    if presentation_json.len() > MAX_PRESENTATION_JSON_BYTES {
        return Err("Imported presentation exceeds the Brightdesk JSON size limit.".to_owned());
    }

    Ok(PptxImportResult {
        presentation_json,
        slides,
        missing_slides,
        warnings,
    })
}

fn export_pptx_json(presentation_json: &str) -> Result<Vec<u8>, String> {
    if presentation_json.len() > MAX_PRESENTATION_JSON_BYTES {
        return Err("Presentation JSON exceeds the Brightdesk size limit.".to_owned());
    }

    let presentation: Presentation =
        serde_json::from_str(presentation_json).map_err(|error| error.to_string())?;
    let bytes = deckcraft_pptx::export(&presentation).map_err(|error| error.to_string())?;
    ensure_pptx_size(bytes.len())?;
    Ok(bytes)
}

fn ensure_pptx_size(size: usize) -> Result<(), String> {
    if size > MAX_PPTX_BYTES {
        return Err("PPTX data exceeds the Brightdesk 50 MiB size limit.".to_owned());
    }
    Ok(())
}

/// Imports a PPTX file locally and returns DeckCraft's structured presentation model as JSON.
/// The caller owns mapping that model into Brightdesk's persisted slide model.
#[napi(js_name = "importPptx")]
pub fn import_pptx(bytes: Buffer) -> napi::Result<PptxImportResult> {
    import_pptx_bytes(bytes.as_ref()).map_err(napi::Error::from_reason)
}

/// Exports the supplied DeckCraft presentation JSON to a local PPTX byte buffer.
#[napi(js_name = "exportPptx")]
pub fn export_pptx(presentation_json: String) -> napi::Result<Buffer> {
    export_pptx_json(&presentation_json)
        .map(Buffer::from)
        .map_err(napi::Error::from_reason)
}

/// Reports the exact upstream source and the replacement shared-library pin used by this build.
#[napi(js_name = "engineInfo")]
pub fn engine_info() -> NativeEngineInfo {
    NativeEngineInfo {
        name: "Brightdesk Decks Native Presentation Adapter".to_owned(),
        deckcraft_version: "0.20.0".to_owned(),
        deckcraft_commit: "720c81d951b5e74f4c3d547334a27fc89d952405".to_owned(),
        craft_libs_commit: "82ae5969349f2f70175011e01983eea32e4ae905".to_owned(),
        max_pptx_bytes: MAX_PPTX_BYTES as f64,
        local_processing: true,
        network_access: false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pptx_size_guard_accepts_limit_and_rejects_over_limit() {
        assert!(ensure_pptx_size(MAX_PPTX_BYTES).is_ok());
        assert!(ensure_pptx_size(MAX_PPTX_BYTES + 1).is_err());
    }

    #[test]
    fn invalid_pptx_is_rejected_without_panicking() {
        let result = import_pptx_bytes(b"not a PowerPoint file");
        assert!(result.is_err());
    }

    #[test]
    fn new_presentation_exports_and_imports_through_the_native_model() {
        let original = deckcraft_model::defaults::new_presentation(None);
        let json = serde_json::to_string(&original).expect("serialise fixture presentation");
        let pptx = export_pptx_json(&json).expect("export fixture presentation");
        let imported = import_pptx_bytes(&pptx).expect("import fixture presentation");
        let restored: Presentation =
            serde_json::from_str(&imported.presentation_json).expect("decode imported model");

        assert_eq!(restored.slides.len(), original.slides.len());
        assert_eq!(restored.masters.len(), original.masters.len());
        assert_eq!(imported.slides.len(), original.slides.len());
        assert!(imported.missing_slides.is_empty());
    }
}
