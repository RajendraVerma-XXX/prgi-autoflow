
import { execFileSync } from "child_process";
import fs from "fs";
import path from "path";

const ARTIFACTS_DIR =
    path.resolve(
        process.cwd(),
        "artifacts"
    );

const RUN_STATUS_PATH =
    path.resolve(
        ARTIFACTS_DIR,
        "prgi-run-status.json"
    );

function speak(
    message: string
): void {

    if (
        process.platform !==
        "win32"
    ) {
        console.log(
            `[VOICE] ${message}`
        );

        return;
    }

    try {

        const escapedMessage =
            message.replace(
                /'/g,
                "''"
            );

        const powershellCommand =
            [
                "Add-Type -AssemblyName System.Speech;",
                "$speaker = New-Object System.Speech.Synthesis.SpeechSynthesizer;",
                "$speaker.Rate = 0;",
                "$speaker.Volume = 100;",
                `$speaker.Speak('${escapedMessage}');`,
                "$speaker.Dispose();"
            ].join(" ");

        execFileSync(
            "powershell.exe",
            [
                "-NoProfile",
                "-NonInteractive",
                "-ExecutionPolicy",
                "Bypass",
                "-Command",
                powershellCommand
            ],
            {
                windowsHide: true,
                stdio: "ignore"
            }
        );

    } catch (error) {

        console.log(
            `[VOICE] Unable to speak: ${message}`
        );

        console.log(error);
    }
}

export default async function globalSetup(): Promise<void> {

    fs.mkdirSync(
        ARTIFACTS_DIR,
        {
            recursive: true
        }
    );

    fs.writeFileSync(
        RUN_STATUS_PATH,
        JSON.stringify(
            {
                started: true,
                failed: false
            },
            null,
            2
        ),
        "utf8"
    );

    speak(
        "PRGI automation started."
    );
}

