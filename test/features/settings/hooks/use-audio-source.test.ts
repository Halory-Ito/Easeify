import { expect, it } from "vite-plus/test";
import { parseAudioSourceSettings } from "@/features/settings/hooks/use-audio-source";

it("parses valid settings and falls back safely on invalid storage values", () => {
  expect(parseAudioSourceSettings(null)).toEqual({ quality: "exhigh", preferLocal: true });
  expect(parseAudioSourceSettings("not-json")).toEqual({ quality: "exhigh", preferLocal: true });
  expect(parseAudioSourceSettings('{"quality":"lossless","preferLocal":false}')).toEqual({
    quality: "lossless",
    preferLocal: false,
  });
  expect(parseAudioSourceSettings('{"quality":"unknown","preferLocal":"yes"}')).toEqual({
    quality: "exhigh",
    preferLocal: true,
  });
});
