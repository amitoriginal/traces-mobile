# Makes an Xcode project with nothing in it but Look.swift. CocoaPods brings the library for it along.
require 'xcodeproj'

folder = ARGV[0]
project = Xcodeproj::Project.new(File.join(folder, 'Look.xcodeproj'))
target = project.new_target(:ui_test_bundle, 'Look', :ios, '26.0')
target.add_file_references([project.main_group.new_file(File.expand_path('Look.swift', __dir__))])
target.build_configurations.each do |configuration|
  configuration.build_settings.merge!(
    'PRODUCT_BUNDLE_IDENTIFIER' => 'io.github.amitoriginal.traces.look',
    'GENERATE_INFOPLIST_FILE' => 'YES',
    'SWIFT_VERSION' => '5.0',
    'CODE_SIGN_IDENTITY' => '-',
    'TARGETED_DEVICE_FAMILY' => '1'
  )
end
project.save
scheme = Xcodeproj::XCScheme.new
scheme.add_test_target(target)
scheme.save_as(project.path, 'Look')
