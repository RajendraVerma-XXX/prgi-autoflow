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
        '$speaker.SelectVoice("Microsoft Zira Desktop");',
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

export default async function globalTeardown(): Promise<void> {

    let failed = false;

    try {

        if (
            fs.existsSync(
                RUN_STATUS_PATH
            )
        ) {

            const content =
                fs.readFileSync(
                    RUN_STATUS_PATH,
                    "utf8"
                );

            const status =
                JSON.parse(content);

            failed =
                status.failed === true;
        }

    } catch {
        failed = false;
    }

    if (failed) {

        speak(
            "PRGI automation failed."
        );

    } else {

        speak(
            "PRGI automation completed successfully."
        );
    }
}