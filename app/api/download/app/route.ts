import { NextResponse } from "next/server";
import { readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { existsSync } from "node:fs";

export const dynamic = "force-dynamic";

/**
 * Universal Mobile App Download Endpoint.
 * Automatically serves the platform-appropriate binary with forced browser attachment headers.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const userAgent = request.headers.get("user-agent") || "";
  const requestedPlatform = searchParams.get("platform")?.toLowerCase();

  const isIos = requestedPlatform === "ios" || requestedPlatform === "apple" || /iPad|iPhone|iPod/.test(userAgent);
  const isAndroid = requestedPlatform === "android" || /Android/.test(userAgent) || !isIos;

  const publicDir = join(process.cwd(), "public", "downloads");

  if (isAndroid) {
    const candidatePaths = [
      join(publicDir, "LegalEase.apk"),
      join(publicDir, "legalease-android.apk"),
      join(process.cwd(), "flutter_app", "build", "app", "outputs", "flutter-apk", "app-release.apk"),
      join(process.cwd(), "flutter_app", "LegalEase-Android.apk"),
    ];

    let filePath = candidatePaths.find((p) => existsSync(p));

    if (!filePath) {
      return NextResponse.json(
        { error: "Android APK package is currently being generated. Please try again in a few moments." },
        { status: 404 }
      );
    }

    const fileBuffer = await readFile(filePath);
    const fileStat = await stat(filePath);

    return new Response(fileBuffer, {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.android.package-archive",
        "Content-Disposition": 'attachment; filename="LegalEase-v1.0.apk"',
        "Content-Length": String(fileStat.size),
        "Cache-Control": "public, max-age=3600",
      },
    });
  }

  // iOS package
  const iosCandidatePaths = [
    join(publicDir, "legalease-ios.ipa"),
    join(process.cwd(), "flutter_app", "LegalEase-iOS.ipa"),
  ];

  let iosPath = iosCandidatePaths.find((p) => existsSync(p));

  if (!iosPath) {
    return NextResponse.json(
      { error: "iOS package unavailable." },
      { status: 404 }
    );
  }

  const iosBuffer = await readFile(iosPath);
  const iosStat = await stat(iosPath);

  return new Response(iosBuffer, {
    status: 200,
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": 'attachment; filename="LegalEase-v1.0.ipa"',
      "Content-Length": String(iosStat.size),
      "Cache-Control": "public, max-age=3600",
    },
  });
}
