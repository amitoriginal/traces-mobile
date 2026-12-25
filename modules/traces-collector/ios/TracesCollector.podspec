Pod::Spec.new do |s|
  s.name           = 'TracesCollector'
  s.version        = '0.1.0'
  s.summary        = 'Saves where the days go'
  s.description    = 'Writes places down as they are visited, and reads steps and the places of photos, all of it on this iPhone.'
  s.license        = 'UNLICENSED'
  s.author         = 'amitoriginal'
  s.homepage       = 'https://github.com/amitoriginal/traces-mobile'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: 'https://github.com/amitoriginal/traces-mobile.git' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks     = 'CoreLocation', 'HealthKit', 'Photos'
  s.source_files   = '**/*.swift'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES', 'SWIFT_COMPILATION_MODE' => 'wholemodule' }
end
