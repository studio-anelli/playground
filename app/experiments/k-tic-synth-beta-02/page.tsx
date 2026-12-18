import KineticPatchSynth from "@/components/kinetic-patch-synth-beta-02";
import "./patch.css";
import "./beta.css";

export const metadata = { title: "K-TIC-SYNTH β02 · Playground", description: "Animate typography with a patch matrix and reactive visual signals." };
export default function Page() { return <KineticPatchSynth beta />; }
