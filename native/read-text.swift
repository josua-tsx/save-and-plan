// Reads the text in an image with Apple Vision and prints {"text": "..."}.
// Exit codes: 0 read, 2 the image can't be opened, 1 anything else.
import Foundation
import ImageIO
import Vision

func fail(_ message: String, code: Int32) -> Never {
  FileHandle.standardError.write(Data((message + "\n").utf8))
  exit(code)
}

guard CommandLine.arguments.count == 2 else { fail("usage: read-text <image>", code: 1) }
let url = URL(fileURLWithPath: CommandLine.arguments[1])

guard
  let source = CGImageSourceCreateWithURL(url as CFURL, nil),
  let image = CGImageSourceCreateImageAtIndex(source, 0, nil),
  image.width > 0, image.height > 0
else { fail("can't open the image", code: 2) }

let request = VNRecognizeTextRequest()
request.recognitionLevel = .accurate
request.usesLanguageCorrection = true
request.automaticallyDetectsLanguage = true

do {
  try VNImageRequestHandler(cgImage: image).perform([request])
  let lines = (request.results ?? []).compactMap { $0.topCandidates(1).first?.string }
  let data = try JSONSerialization.data(withJSONObject: ["text": lines.joined(separator: "\n")])
  FileHandle.standardOutput.write(data)
} catch {
  fail(error.localizedDescription, code: 1)
}
