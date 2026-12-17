import KineticPatchSynth from "@/components/kinetic-patch-synth";
import "../kinetic-patch-synth/patch.css";
import "./beta.css";

export const metadata = { title: "K-TIC-SYNTH β02 · Playground", robots: { index: false } };
export default function Page() { return <KineticPatchSynth beta />; }
